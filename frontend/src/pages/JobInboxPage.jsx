// 그룹 공고의 여러 계열사·직무를 검토하고 선택한 직무만 관심 공고로 옮기는 공고 수집함입니다.

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Badge from "../components/ui/Badge.jsx";
import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import Input from "../components/ui/Input.jsx";
import Modal from "../components/ui/Modal.jsx";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../components/ui/PageState.jsx";
import { useAuth } from "../contexts/AuthContext.jsx";
import { usePageHeader } from "../contexts/PageHeaderContext.jsx";
import {
  analyzeJobUrl,
  createJobImport,
  createJobImportPosition,
  deleteJobImport,
  deleteJobImportPosition,
  getJobImports,
  saveJobImportsBatch,
  updateJobImportPosition,
} from "../services/api.js";

const statusLabels = {
  new: "검토 전",
  saved: "관심 공고 저장 완료",
};
const statusTones = { new: "info", saved: "success" };
const employmentTypes = [
  "",
  "정규직",
  "계약직",
  "인턴",
  "프리랜서",
  "파견직",
  "기타",
];
const emptyPosition = {
  company_name: "",
  position: "",
  location: "",
  employment_type: "",
  experience_level: "",
  description: "",
  required_skills: "",
  preferred_skills: "",
  deadline: "",
};

function positionForm(item = {}) {
  return {
    ...emptyPosition,
    ...item,
    required_skills: (item.required_skills || []).join(", "),
    preferred_skills: (item.preferred_skills || []).join(", "),
  };
}
function positionPayload(item, sortOrder = 0) {
  return {
    company_name: item.company_name.trim(),
    position: item.position.trim(),
    location: item.location.trim() || null,
    employment_type: item.employment_type || null,
    experience_level: item.experience_level.trim() || null,
    description: item.description.trim() || null,
    required_skills: item.required_skills
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
    preferred_skills: item.preferred_skills
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
    deadline: item.deadline || null,
    sort_order: sortOrder,
  };
}

function PositionFields({ value, onChange, prefix = "" }) {
  const change = (event) =>
    onChange({ ...value, [event.target.name]: event.target.value });
  return (
    <div className="form-grid form-grid--two">
      <Input
        name="company_name"
        label="계열사·회사명 *"
        value={value.company_name}
        onChange={change}
        required
      />
      <Input
        name="position"
        label="직무명 *"
        value={value.position}
        onChange={change}
        required
      />
      <Input
        name="location"
        label="지역"
        value={value.location}
        onChange={change}
      />
      <label className="field">
        <span className="field__label">고용 형태</span>
        <select
          name="employment_type"
          className="input select"
          value={value.employment_type}
          onChange={change}
        >
          {employmentTypes.map((item) => (
            <option value={item} key={item || "empty"}>
              {item || "선택 안 함"}
            </option>
          ))}
        </select>
      </label>
      <Input
        name="experience_level"
        label="경력 조건"
        value={value.experience_level}
        onChange={change}
      />
      <Input
        name="deadline"
        label="마감일"
        type="date"
        value={value.deadline || ""}
        onChange={change}
      />
      <Input
        name="required_skills"
        label="필수 기술 (쉼표로 구분)"
        value={value.required_skills}
        onChange={change}
      />
      <Input
        name="preferred_skills"
        label="우대 기술 (쉼표로 구분)"
        value={value.preferred_skills}
        onChange={change}
      />
      <label className="field form-field--wide">
        <span className="field__label">{prefix}직무 설명</span>
        <textarea
          className="input textarea textarea--tall"
          name="description"
          value={value.description || ""}
          onChange={change}
        />
      </label>
    </div>
  );
}

function JobInboxPage() {
  const { session } = useAuth();
  const token = session?.access_token;
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [url, setUrl] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("new");
  const [selected, setSelected] = useState([]);
  const [analysis, setAnalysis] = useState(null);
  const [analysisPositions, setAnalysisPositions] = useState([]);
  const [positionEditor, setPositionEditor] = useState(null);
  const [positionValue, setPositionValue] = useState(emptyPosition);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  usePageHeader("공고 수집");
  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const response = await getJobImports(token, {
        search,
        status,
        limit: 100,
        offset: 0,
      });
      setItems(response.items);
      setTotal(response.total);
      const available = response.items
        .flatMap((item) => item.positions || [])
        .filter((p) => p.status !== "excluded")
        .map((p) => p.id);
      setSelected((current) => current.filter((id) => available.includes(id)));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [token, search, status]);
  useEffect(() => {
    load();
  }, [load]);
  const selectable = useMemo(
    () =>
      items
        .flatMap((item) => item.positions || [])
        .filter((position) => position.status !== "excluded"),
    [items],
  );
  const selectedToSave = useMemo(
    () =>
      items
        .flatMap((item) => item.positions || [])
        .filter(
          (position) =>
            selected.includes(position.id) && position.status !== "saved",
        )
        .map((position) => position.id),
    [items, selected],
  );

  async function analyze(event) {
    event.preventDefault();
    setAnalyzing(true);
    setError("");
    setMessage("");
    try {
      const result = await analyzeJobUrl(token, url.trim());
      setAnalysis(result);
      setAnalysisPositions((result.positions || [result]).map(positionForm));
      setFormError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setAnalyzing(false);
    }
  }
  function updateAnalyzed(index, value) {
    setAnalysisPositions((current) =>
      current.map((item, i) => (i === index ? value : item)),
    );
  }
  async function saveAnalysis(event) {
    event.preventDefault();
    if (!analysisPositions.length)
      return setFormError("저장할 모집 직무를 하나 이상 추가해주세요.");
    if (
      analysisPositions.some(
        (item) => !item.company_name.trim() || !item.position.trim(),
      )
    )
      return setFormError("모든 직무의 회사명과 직무명을 입력해주세요.");
    setSaving(true);
    setFormError("");
    const positions = analysisPositions.map(positionPayload);
    const first = positions[0];
    const payload = {
      source_type: "url",
      source_name: analysis.source_name || null,
      source_url: analysis.source_url,
      external_id: analysis.external_id || null,
      ...first,
      analysis_warnings: analysis.analysis_warnings || [],
      raw_data: analysis.raw_data || {},
      positions,
    };
    try {
      await createJobImport(token, payload);
      setAnalysis(null);
      setUrl("");
      setMessage(`${positions.length}개의 모집 직무를 수집함에 저장했습니다.`);
      await load();
    } catch (e) {
      setFormError(e.message);
    } finally {
      setSaving(false);
    }
  }
  function openPosition(importItem, position = null) {
    setPositionEditor({ importItem, position });
    setPositionValue(positionForm(position || {}));
    setFormError("");
  }
  async function savePosition(event) {
    event.preventDefault();
    if (!positionValue.company_name.trim() || !positionValue.position.trim())
      return setFormError("회사명과 직무명을 입력해주세요.");
    setSaving(true);
    try {
      const payload = positionPayload(
        positionValue,
        positionEditor.position?.sort_order ||
          positionEditor.importItem.positions.length,
      );
      if (positionEditor.position)
        await updateJobImportPosition(
          token,
          positionEditor.position.id,
          payload,
        );
      else
        await createJobImportPosition(
          token,
          positionEditor.importItem.id,
          payload,
        );
      setPositionEditor(null);
      await load();
    } catch (e) {
      setFormError(e.message);
    } finally {
      setSaving(false);
    }
  }
  function toggle(id) {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }
  async function saveIds(ids) {
    if (!ids.length) return;
    setSaving(true);
    setError("");
    try {
      const response = await saveJobImportsBatch(token, ids);
      setMessage(
        `${response.saved.length}개 직무를 관심 공고에 담았습니다.${response.failed.length ? ` ${response.failed.length}개는 저장하지 못했습니다.` : ""}`,
      );
      setSelected([]);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }
  async function removeTarget() {
    setSaving(true);
    try {
      if (deleteTarget.type === "import")
        await deleteJobImport(token, deleteTarget.item.id);
      else if (deleteTarget.type === "selected") {
        await Promise.all(
          deleteTarget.ids.map((id) => deleteJobImportPosition(token, id)),
        );
        setSelected([]);
        setMessage(`${deleteTarget.ids.length}개 직무를 삭제했습니다.`);
      } else await deleteJobImportPosition(token, deleteTarget.item.id);
      setDeleteTarget(null);
      await load();
    } catch (e) {
      setError(e.message);
      setDeleteTarget(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="job-inbox-page">
      <Card title="URL로 공고 가져오기">
        <form className="job-url-form" onSubmit={analyze}>
          <input
            className="input"
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://... 채용공고 URL을 붙여넣으세요"
            required
          />
          <Button disabled={analyzing}>
            {analyzing ? "페이지 분석 중..." : "분석하기"}
          </Button>
        </form>
        <p className="job-url-help">
          그룹 공고는 분석된 계열사·직무를 각각 확인한 뒤 저장할 수 있습니다.
        </p>
      </Card>
      <Card className="jobs-toolbar">
        <form
          className="jobs-search"
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(searchInput.trim());
          }}
        >
          <input
            className="input"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="회사명 또는 직무 검색"
          />
          <Button variant="secondary">검색</Button>
        </form>
        <div className="jobs-filters">
          <select
            className="input select"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">전체 상태</option>
            {Object.entries(statusLabels).map(([v, l]) => (
              <option value={v} key={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </Card>
      <div className="inbox-actions">
        <div>
          <strong>총 {total}개의 원본 공고</strong>
          {selected.length > 0 && <span>{selected.length}개 직무 선택</span>}
        </div>
        <div>
          {selectable.length > 0 && (
            <Button
              variant="secondary"
              onClick={() =>
                setSelected(
                  selected.length === selectable.length
                    ? []
                    : selectable.map((item) => item.id),
                )
              }
            >
              {selected.length === selectable.length
                ? "선택 해제"
                : "전체 직무 선택"}
            </Button>
          )}
          <Button
            variant="danger"
            disabled={!selected.length || saving}
            onClick={() =>
              setDeleteTarget({ type: "selected", ids: [...selected] })
            }
          >
            선택 삭제
          </Button>
          <Button
            disabled={!selectedToSave.length || saving}
            onClick={() => saveIds(selectedToSave)}
          >
            선택한 직무 관심 공고에 담기
          </Button>
        </div>
      </div>
      {message && <p className="form-success">{message}</p>}
      {error && <p className="form-error">{error}</p>}
      {loading ? (
        <Card>
          <LoadingState message="수집한 공고를 불러오는 중입니다." />
        </Card>
      ) : error && !items.length ? (
        <Card>
          <ErrorState
            message={error}
            action={<Button onClick={load}>다시 시도</Button>}
          />
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            title="조건에 맞는 수집 공고가 없습니다."
            description="채용공고 URL을 분석해 첫 공고를 추가해보세요."
          />
        </Card>
      ) : (
        <div className="inbox-list">
          {items.map((item) => (
            <Card key={item.id} className="inbox-group">
              <div className="inbox-group__header">
                <div>
                  <div>
                    <Badge>{item.source_name || "URL 수집"}</Badge>
                    <span>{item.positions.length}개 모집 직무</span>
                  </div>
                  <a href={item.source_url} target="_blank" rel="noreferrer">
                    원본 공고 보기 ↗
                  </a>
                </div>
                <div>
                  <Button
                    variant="secondary"
                    onClick={() => openPosition(item)}
                  >
                    + 직무 추가
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => setDeleteTarget({ type: "import", item })}
                  >
                    원본 삭제
                  </Button>
                </div>
              </div>
              <div className="inbox-position-list">
                {item.positions.map((position) => (
                  <article
                    className={`inbox-position ${selected.includes(position.id) ? "inbox-position--selected" : ""}`}
                    key={position.id}
                  >
                    <label className="inbox-select">
                      <input
                        type="checkbox"
                        checked={selected.includes(position.id)}
                        onChange={() => toggle(position.id)}
                      />
                      <span className="sr-only">직무 선택</span>
                    </label>
                    <div className="inbox-position__body">
                      <div>
                        <h3>
                          {position.company_name} · {position.position}
                        </h3>
                        {statusLabels[position.status] && (
                          <Badge tone={statusTones[position.status]}>
                            {statusLabels[position.status]}
                          </Badge>
                        )}
                      </div>
                      <p>
                        {[
                          position.location,
                          position.employment_type,
                          position.experience_level,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "근무 조건 정보 없음"}
                      </p>
                      <span>
                        {position.deadline
                          ? `마감 ${position.deadline}`
                          : "마감일 미정"}
                      </span>
                    </div>
                    <div className="inbox-item__buttons">
                      {position.status === "saved" && position.job_id ? (
                        <Link
                          className="button button--primary"
                          to={`/jobs/${position.job_id}`}
                        >
                          관심 공고에서 보기
                        </Link>
                      ) : (
                        <Button
                          onClick={() => saveIds([position.id])}
                          disabled={saving}
                        >
                          관심 공고에 담기
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        onClick={() => openPosition(item, position)}
                      >
                        수정
                      </Button>
                      <Button
                        variant="danger"
                        onClick={() =>
                          setDeleteTarget({ type: "position", item: position })
                        }
                      >
                        삭제
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
      <Modal
        isOpen={Boolean(analysis)}
        title="공고 분석 결과 확인"
        className="modal--wide"
        onClose={() => !saving && setAnalysis(null)}
      >
        {analysis && (
          <form className="job-form" onSubmit={saveAnalysis}>
            {analysis.existing_import && (
              <p className="inbox-duplicate">이미 수집함에 등록된 URL입니다.</p>
            )}
            {analysis.analysis_warnings?.length > 0 && (
              <div className="inbox-analysis-warnings">
                {analysis.analysis_warnings.map((warning) => (
                  <span key={warning}>• {warning}</span>
                ))}
              </div>
            )}
            {analysis.raw_data?.image_type && (
              <details className="inbox-ocr-review">
                <summary>이미지형 공고 OCR 결과 확인</summary>
                {analysis.raw_data.image_urls?.[0] && (
                  <a
                    href={analysis.raw_data.image_urls[0]}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <img
                      src={analysis.raw_data.image_urls[0]}
                      alt="OCR로 분석한 원본 채용공고"
                    />
                  </a>
                )}
                <p>
                  OCR이 제안한 직무는 아래 입력란에서 수정하거나 삭제할 수
                  있습니다.
                </p>
                <pre>{analysis.raw_data.ocr_text}</pre>
              </details>
            )}
            <div className="inbox-analysis-heading">
              <strong>모집 직무 {analysisPositions.length}개</strong>
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  setAnalysisPositions((current) => [
                    ...current,
                    positionForm(),
                  ])
                }
              >
                + 직무 추가
              </Button>
            </div>
            {analysisPositions.map((position, index) => (
              <section className="inbox-analysis-position" key={index}>
                <div className="inbox-analysis-position__header">
                  <strong>직무 {index + 1}</strong>
                  {analysisPositions.length > 1 && (
                    <Button
                      type="button"
                      variant="danger"
                      onClick={() =>
                        setAnalysisPositions((current) =>
                          current.filter((_, i) => i !== index),
                        )
                      }
                    >
                      삭제
                    </Button>
                  )}
                </div>
                <PositionFields
                  value={position}
                  onChange={(value) => updateAnalyzed(index, value)}
                />
              </section>
            ))}
            <a
              className="text-link"
              href={analysis.source_url}
              target="_blank"
              rel="noreferrer"
            >
              원본 공고 확인 ↗
            </a>
            {formError && <p className="form-error">{formError}</p>}
            <div className="modal-actions">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setAnalysis(null)}
              >
                취소
              </Button>
              <Button disabled={saving || Boolean(analysis.existing_import)}>
                {saving ? "저장 중..." : "수집함에 저장"}
              </Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        isOpen={Boolean(positionEditor)}
        title={positionEditor?.position ? "모집 직무 수정" : "모집 직무 추가"}
        className="modal--wide"
        onClose={() => !saving && setPositionEditor(null)}
      >
        {positionEditor && (
          <form className="job-form" onSubmit={savePosition}>
            <PositionFields value={positionValue} onChange={setPositionValue} />
            {formError && <p className="form-error">{formError}</p>}
            <div className="modal-actions">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setPositionEditor(null)}
              >
                취소
              </Button>
              <Button disabled={saving}>
                {saving ? "저장 중..." : "저장"}
              </Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget?.type === "import"
            ? "원본 공고 삭제"
            : deleteTarget?.type === "selected"
              ? "선택한 직무 삭제"
              : "모집 직무 삭제"
        }
        onClose={() => !saving && setDeleteTarget(null)}
      >
        {deleteTarget && (
          <div>
            <p>
              {deleteTarget.type === "import"
                ? "이 원본 공고와 아래의 모든 모집 직무를 수집함에서 삭제할까요?"
                : deleteTarget.type === "selected"
                  ? `선택한 ${deleteTarget.ids.length}개 직무를 수집함에서 삭제할까요?`
                  : `${deleteTarget.item.company_name} · ${deleteTarget.item.position} 직무를 삭제할까요?`}{" "}
              관심 공고에 이미 저장된 공고는 삭제되지 않습니다.
            </p>
            <div className="modal-actions">
              <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
                취소
              </Button>
              <Button variant="danger" disabled={saving} onClick={removeTarget}>
                삭제
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}

export default JobInboxPage;
