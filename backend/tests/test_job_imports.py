"""공고 URL 분석과 수집함 API, 내부 주소 차단 및 로그인 보호를 검사합니다."""

import unittest
from unittest.mock import Mock, patch
from uuid import UUID

from bs4 import BeautifulSoup
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.main import app
from app.routers.job_imports import get_job_imports_service
from app.services.job_url_analyzer import JobUrlAnalyzer
from app.services.job_image_ocr import JobImageOcrAnalyzer

IMPORT_ID = UUID("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")


class JobUrlAnalyzerTests(unittest.TestCase):
    def test_json_ld_job_posting_is_parsed(self):
        html = '''<html><head><meta property="og:site_name" content="채용사이트"><script type="application/ld+json">
        {"@type":"JobPosting","title":"프론트엔드 개발자","hiringOrganization":{"name":"JobFlow"},
        "description":"<p>React TypeScript 필수, 우대사항 AWS</p>","validThrough":"2026-09-30",
        "jobLocation":{"address":{"addressRegion":"서울","addressLocality":"강남구"}}}</script></head></html>'''
        analyzer = JobUrlAnalyzer(); soup = BeautifulSoup(html, "html.parser")
        result = analyzer._from_posting(analyzer._find_job_posting(soup), soup, "https://example.com/jobs/1")
        self.assertEqual(result["company_name"], "JobFlow")
        self.assertEqual(result["deadline"], "2026-09-30")
        self.assertIn("React", result["required_skills"])
        self.assertIn("AWS", result["preferred_skills"])

    def test_localhost_url_is_blocked(self):
        with self.assertRaises(HTTPException):
            JobUrlAnalyzer._validate_public_url("http://127.0.0.1:8000/docs")

    def test_street_address_and_multiple_locations_are_parsed(self):
        locations = [
            {"address": {"addressRegion": "Seoul", "addressLocality": "Gangnam", "streetAddress": "Teheran-ro 1"}},
            {"address": {"streetAddress": "Gyeonggi Seongnam Pangyo-ro 2"}},
        ]
        result = JobUrlAnalyzer._location_from_posting(locations)
        self.assertEqual(result, "Seoul Gangnam Teheran-ro 1 / Gyeonggi Seongnam Pangyo-ro 2")

    def test_visible_workplace_address_is_used_as_fallback(self):
        soup = BeautifulSoup(
            "<div><strong>\uadfc\ubb34\uc9c0\uc8fc\uc18c</strong><span>\uc11c\uc6b8 \uc911\uad6c \uc138\uc885\ub300\ub85c 1 \uc9c0\ub3c4\ubcf4\uae30</span></div>",
            "html.parser",
        )
        self.assertEqual(JobUrlAnalyzer._location_from_html(soup), "\uc11c\uc6b8 \uc911\uad6c \uc138\uc885\ub300\ub85c 1")

    def test_jobkorea_id_is_extracted_safely(self):
        self.assertEqual(
            JobImageOcrAnalyzer._jobkorea_id("https://www.jobkorea.co.kr/Recruit/GI_Read/49748939?Oem_Code=C1"),
            "49748939",
        )
        self.assertIsNone(JobImageOcrAnalyzer._jobkorea_id("https://eviljobkorea.co.kr/Recruit/GI_Read/49748939"))

    def test_posco_id_and_detail_image_are_extracted_safely(self):
        url = "https://recruit.posco.com/h22a01-front/H22A1001.html?id=695003"
        self.assertEqual(JobImageOcrAnalyzer._posco_id(url), "695003")
        self.assertIsNone(JobImageOcrAnalyzer._posco_id("https://recruit.posco.com.evil.test/page?id=695003"))
        payload = {
            "COMPANY_NAME": "포스코",
            "ACTIVE_DATE": "2026-09-01(화) 10:00 ~ 2026-09-16(수) 15:01",
            "DOC_CONT": '<p><img src="https://recruit.posco.com/posting.jpeg"></p>',
            "HR_AFTC_MRG_ADOP_NTIC_SUJX": "2026년 하반기 신입사원 채용",
            "HR_AFTC_MRG_ADOP_CLTA_TP_TP_NM": "신입사원",
        }
        analyzer = JobImageOcrAnalyzer()
        with patch.object(analyzer, "_get_json", return_value=payload):
            metadata, image_url = analyzer._find_posco_detail_image(url)
        self.assertEqual(image_url, "https://recruit.posco.com/posting.jpeg")
        self.assertEqual(metadata["company_name"], "포스코")
        self.assertEqual(metadata["posting_id"], "695003")

    def test_posco_official_metadata_replaces_dynamic_page_shell(self):
        analyzer = JobUrlAnalyzer()
        image_result = {
            "image_type": True,
            "image_urls": ["https://recruit.posco.com/posting.jpeg"],
            "position_details": [{"position": "잘못 인식된 OCR 직무"}],
            "source_metadata": {
                "provider": "posco",
                "posting_id": "695003",
                "company_name": "포스코",
                "title": "2026년 하반기 포스코 신입사원 채용",
                "active_date": "2026-09-01(화) 10:00 ~ 2026-09-16(수) 15:01",
                "recruitment_type": "신입사원",
            },
        }
        with patch.object(analyzer, "_fetch", return_value=(
            "https://recruit.posco.com/h22a01-front/H22A1001.html?id=695003",
            "<html><head><title>채용</title></head><body>동적 페이지</body></html>",
        )), patch("app.services.job_url_analyzer.JobImageOcrAnalyzer.analyze", return_value=image_result), patch(
            "app.services.job_url_analyzer.JobImageAiAnalyzer.analyze", return_value=None
        ):
            result = analyzer.analyze("https://recruit.posco.com/h22a01-front/H22A1001.html?id=695003")
        self.assertEqual(result["company_name"], "포스코")
        self.assertEqual(result["position"], "2026년 하반기 포스코 신입사원 채용")
        self.assertEqual(result["deadline"], "2026-09-16")
        self.assertEqual(result["experience_level"], "신입")
        self.assertNotEqual(result["position"], "잘못 인식된 OCR 직무")

    def test_ai_image_positions_take_priority_over_ocr_rows(self):
        analyzer = JobUrlAnalyzer()
        image_result = {
            "image_type": True,
            "image_urls": ["https://file1.jobkorea.co.kr/posting.png"],
            "ocr_text": "직무 안전 R&D",
            "position_details": [],
        }
        ai_result = {
            "company_name": "포스코퓨처엠",
            "deadline": "2026-09-14",
            "common_requirements": "공통 지원 자격",
            "warnings": [],
            "positions": [{
                "position": "안전 (경력)", "experience_level": "경력", "location": "포항",
                "employment_type": "정규직", "description": "안전관리", "required_skills": ["산업안전기사"],
                "preferred_skills": [], "confidence": 0.95, "evidence": "안전 (경력)",
            }],
        }
        html = '''<script type="application/ld+json">{
          "@type":"JobPosting", "title":"통합 채용", "hiringOrganization":{"name":"포스코퓨처엠"},
          "validThrough":"2026-09-14"
        }</script>'''
        with patch.object(analyzer, "_fetch", return_value=("https://www.jobkorea.co.kr/Recruit/GI_Read/1", html)), patch(
            "app.services.job_url_analyzer.JobImageOcrAnalyzer.analyze", return_value=image_result
        ), patch("app.services.job_url_analyzer.JobImageAiAnalyzer.analyze", return_value=ai_result):
            result = analyzer.analyze("https://www.jobkorea.co.kr/Recruit/GI_Read/1")
        self.assertEqual([item["position"] for item in result["positions"]], ["안전 (경력)"])
        self.assertEqual(result["positions"][0]["required_skills"], ["산업안전기사"])
        self.assertTrue(result["raw_data"]["ai_analysis_used"])

    def test_incomplete_ai_rows_fall_back_to_ocr_positions(self):
        analyzer = JobUrlAnalyzer()
        image_result = {
            "image_type": True, "image_urls": ["https://file1.jobkorea.co.kr/posting.png"], "ocr_text": "",
            "position_details": [
                {"position": "안전 (경력)", "location": "포항"},
                {"position": "안전 (신입/경력)", "location": "광양"},
            ],
        }
        ai_result = {
            "positions": [{"position": "안전", "confidence": 0.9, "evidence": "안전"}],
            "company_name": "회사", "deadline": None, "common_requirements": None, "warnings": [],
        }
        html = '<script type="application/ld+json">{"@type":"JobPosting","title":"통합 채용","hiringOrganization":{"name":"회사"}}</script>'
        with patch.object(analyzer, "_fetch", return_value=("https://www.jobkorea.co.kr/Recruit/GI_Read/1", html)), patch(
            "app.services.job_url_analyzer.JobImageOcrAnalyzer.analyze", return_value=image_result
        ), patch("app.services.job_url_analyzer.JobImageAiAnalyzer.analyze", return_value=ai_result):
            result = analyzer.analyze("https://www.jobkorea.co.kr/Recruit/GI_Read/1")
        self.assertEqual([item["position"] for item in result["positions"]], ["안전 (경력)", "안전 (신입/경력)"])
        self.assertFalse(result["raw_data"]["ai_analysis_used"])
        self.assertIn("2개 모집 행 중 1개", result["raw_data"]["ai_analysis_rejected_reason"])

    def test_ocr_position_candidates_use_first_table_column(self):
        lines = [
            {"text": "\ubaa8\uc9d1\ubd84\uc57c", "box": [110, 100, 170, 125], "score": 1.0},
            {"text": "\ud544\uc218\uc0ac\ud56d", "box": [280, 100, 340, 125], "score": 1.0},
            {"text": "\uc6b0\ub300\uc0ac\ud56d", "box": [530, 100, 590, 125], "score": 1.0},
            {"text": "\ucc44\uc6a9\uaddc\ubaa8", "box": [715, 100, 775, 125], "score": 1.0},
            {"text": "\uadfc\ubb34\uc9c0", "box": [800, 100, 860, 125], "score": 1.0},
            {"text": "\uacbd\uc601\uae30\ud68d", "box": [115, 150, 170, 175], "score": 1.0},
            {"text": "R&D", "box": [90, 180, 125, 205], "score": 1.0},
            {"text": "\uc804\uacf5\ubb34\uad00", "box": [220, 150, 280, 175], "score": 1.0},
            {"text": "SCM", "box": [120, 210, 160, 235], "score": 1.0},
        ]
        self.assertEqual(JobImageOcrAnalyzer._position_candidates(lines), ["\uacbd\uc601\uae30\ud68d", "SCM"])

    def test_ocr_table_cells_are_assigned_to_each_role(self):
        lines = [
            {"text": "\ubaa8\uc9d1\ubd84\uc57c", "box": [110, 100, 170, 125], "score": 1.0},
            {"text": "\ud544\uc218\uc0ac\ud56d", "box": [280, 100, 340, 125], "score": 1.0},
            {"text": "\uc6b0\ub300\uc0ac\ud56d", "box": [530, 100, 590, 125], "score": 1.0},
            {"text": "\ucc44\uc6a9\uaddc\ubaa8", "box": [715, 100, 775, 125], "score": 1.0},
            {"text": "\uadfc\ubb34\uc9c0", "box": [800, 100, 860, 125], "score": 1.0},
            {"text": "\uacbd\uc601\uae30\ud68d", "box": [115, 150, 170, 175], "score": 1.0},
            {"text": "\uc804\uacf5\ubb34\uad00", "box": [240, 150, 310, 175], "score": 1.0},
            {"text": "\uc601\uc5b4 \ub2a5\ud1b5\uc790", "box": [470, 150, 570, 175], "score": 1.0},
            {"text": "0\uba85", "box": [720, 150, 760, 175], "score": 1.0},
            {"text": "\uc11c\uc6b8/\ub300\uc804", "box": [800, 150, 870, 175], "score": 1.0},
            {"text": "\uc81c\uc870", "box": [120, 210, 160, 235], "score": 1.0},
            {"text": "\uacf5\ud559\uacc4\uc5f4", "box": [240, 210, 320, 235], "score": 1.0},
            {"text": "\ub300\uc804/\uc601\uc8fc/", "box": [800, 205, 880, 225], "score": 1.0},
            {"text": "\uad11\uc8fc/\uc138\uc885", "box": [800, 230, 880, 250], "score": 1.0},
        ]
        details = JobImageOcrAnalyzer._table_positions(lines)
        self.assertEqual(details[0]["location"], "\uc11c\uc6b8/\ub300\uc804")
        self.assertIn("\uc804\uacf5\ubb34\uad00", details[0]["description"])
        self.assertNotIn("\uacf5\ud559\uacc4\uc5f4", details[0]["description"])
        self.assertEqual(details[1]["location"], "\ub300\uc804/\uc601\uc8fc/\uad11\uc8fc/\uc138\uc885")
        self.assertIn("\uacf5\ud559\uacc4\uc5f4", details[1]["description"])

    def test_two_column_career_path_table_is_split_into_roles(self):
        lines = [
            {"text": "\uc9c1\ubb34", "box": [110, 100, 160, 125], "score": 1.0},
            {"text": "\uc9c1\ubb34\uc18c\uac1c", "box": [420, 100, 500, 125], "score": 1.0},
            {"text": "\uad6d\ub0b4\uc601\uc5c5", "box": [105, 160, 175, 185], "score": 1.0},
            {"text": "\uc2e0\uaddc \uac70\ub798\ucc98\ub97c \ubc1c\uad74\ud558\ub294 \uc9c1\ubb34", "box": [300, 155, 690, 185], "score": 1.0},
            {"text": "\ud1b5\ud574 \ub9e4\ucd9c \uc131\uc7a5\uc744 \uc774\ub044\ub294 \uc9c1\ubb34", "box": [120, 190, 280, 215], "score": 1.0},
            {"text": "\ud574\uc678\uc601\uc5c5", "box": [105, 230, 175, 255], "score": 1.0},
            {"text": "\ud574\uc678 \uc2dc\uc7a5\uacfc \ub9e4\ucd9c\uc744 \ud655\ub300\ud558\ub294 \uc9c1\ubb34", "box": [300, 225, 730, 255], "score": 1.0},
            {"text": "\uacf5\ud1b5 \uc9c0\uc6d0\uc790\uaca9", "box": [100, 330, 250, 360], "score": 1.0},
        ]
        details = JobImageOcrAnalyzer._career_path_positions(lines)
        self.assertEqual([item["position"] for item in details], ["\uad6d\ub0b4\uc601\uc5c5", "\ud574\uc678\uc601\uc5c5"])
        self.assertIn("\uc2e0\uaddc \uac70\ub798\ucc98", details[0]["description"])
        self.assertIn("\ud1b5\ud574 \ub9e4\ucd9c \uc131\uc7a5", details[0]["description"])
        self.assertNotIn("\ud574\uc678 \uc2dc\uc7a5", details[0]["description"])

    def test_four_column_job_table_is_split_into_roles(self):
        lines = [
            {"text": "직무", "box": [75, 100, 130, 125], "score": 1.0},
            {"text": "수행 업무", "box": [270, 100, 360, 125], "score": 1.0},
            {"text": "필수 자격", "box": [560, 100, 650, 125], "score": 1.0},
            {"text": "근무지", "box": [840, 100, 900, 125], "score": 1.0},
            {"text": "안전", "box": [80, 170, 125, 195], "score": 1.0},
            {"text": "(경력)", "box": [72, 198, 132, 223], "score": 1.0},
            {"text": "안전관리", "box": [220, 175, 310, 200], "score": 1.0},
            {"text": "산업안전기사", "box": [520, 175, 650, 200], "score": 1.0},
            {"text": "포항", "box": [845, 180, 890, 205], "score": 1.0},
            {"text": "R&D", "box": [78, 360, 128, 385], "score": 1.0},
            {"text": "(양극재,", "box": [62, 388, 140, 413], "score": 1.0},
            {"text": "신입/경력)", "box": [58, 416, 145, 441], "score": 1.0},
            {"text": "양극소재 개발", "box": [215, 370, 350, 395], "score": 1.0},
            {"text": "석사 이상", "box": [535, 370, 620, 395], "score": 1.0},
            {"text": "세종", "box": [845, 380, 890, 405], "score": 1.0},
            {"text": "유의사항", "box": [60, 550, 145, 580], "score": 1.0},
        ]
        details = JobImageOcrAnalyzer._four_column_positions(lines)
        self.assertEqual(
            [item["position"] for item in details],
            ["안전 (경력)", "R&D (양극재, 신입/경력)"],
        )
        self.assertEqual(details[0]["location"], "포항")
        self.assertIn("산업안전기사", details[0]["description"])
        self.assertEqual(details[1]["location"], "세종")
        self.assertEqual(JobImageOcrAnalyzer._join_location(["포항", "포항/", "광양"]), "포항/광양")

    def test_multiple_postings_and_full_time_are_handled(self):
        html = '''<script type="application/ld+json">{"@graph":[
        {"@type":"JobPosting","title":"백엔드","employmentType":"FULL_TIME","hiringOrganization":{"name":"A사"}},
        {"@type":"JobPosting","title":"인턴 개발자","employmentType":"INTERN","hiringOrganization":{"name":"B사"}}
        ]}</script>'''
        analyzer = JobUrlAnalyzer(); soup = BeautifulSoup(html, "html.parser")
        postings = analyzer._find_job_postings(soup)
        results = [analyzer._from_posting(item, soup, "https://example.com/group") for item in postings]
        self.assertEqual(len(results), 2)
        self.assertIsNone(results[0]["employment_type"])
        self.assertEqual(results[1]["employment_type"], "인턴")


class JobImportsApiTests(unittest.TestCase):
    def setUp(self):
        self.service = Mock(); app.dependency_overrides[get_job_imports_service] = lambda: self.service
        self.client = TestClient(app)

    def tearDown(self): app.dependency_overrides.clear()

    def test_list_imports(self):
        self.service.list.return_value = ([], 0)
        response = self.client.get("/job-imports?status=new")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["total"], 0)

    def test_analyze_url(self):
        self.service.analyze.return_value = {"company_name": "JobFlow", "position": "개발자"}
        response = self.client.post("/job-imports/analyze", json={"url": "https://example.com/job"})
        self.assertEqual(response.status_code, 200)

    def test_save_import_to_jobs(self):
        self.service.save_to_jobs.return_value = {"import": {"id": str(IMPORT_ID)}, "job": {"id": "job-id"}}
        self.assertEqual(self.client.post(f"/job-imports/{IMPORT_ID}/save-to-jobs").status_code, 200)


class JobImportsAuthenticationTests(unittest.TestCase):
    def test_imports_require_login(self):
        app.dependency_overrides.clear()
        self.assertEqual(TestClient(app).get("/job-imports").status_code, 401)


if __name__ == "__main__": unittest.main()
