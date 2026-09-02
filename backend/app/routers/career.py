"""Career 통합 조회와 각 경력 정보 영역의 CRUD API 경로를 제공합니다."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.dependencies.auth import AuthenticatedUser, get_current_user
from app.models.career import AwardInput, CareerOverview, CareerProfileInput, CertificationInput, EducationInput, ExperienceInput, ProjectInput, SkillInput
from app.services.career import CareerService

router = APIRouter(prefix="/career", tags=["career"])


def get_career_service(current_user: AuthenticatedUser = Depends(get_current_user)) -> CareerService:
    return CareerService(current_user.access_token, current_user.id)


@router.get("", response_model=CareerOverview)
def get_overview(service: CareerService = Depends(get_career_service)): return service.overview()


@router.put("/profile")
def save_profile(payload: CareerProfileInput, service: CareerService = Depends(get_career_service)):
    return service.save_profile(payload.model_dump(mode="json"))


def not_found(result):
    if result is None: raise HTTPException(status_code=404, detail="Career 정보를 찾을 수 없습니다.")
    return result


@router.post("/experiences", status_code=201)
def create_experience(p: ExperienceInput, s: CareerService = Depends(get_career_service)): return s.create("experiences", p.model_dump(mode="json"))
@router.put("/experiences/{item_id}")
def update_experience(item_id: UUID, p: ExperienceInput, s: CareerService = Depends(get_career_service)): return not_found(s.update("experiences", item_id, p.model_dump(mode="json")))
@router.delete("/experiences/{item_id}", status_code=204)
def delete_experience(item_id: UUID, s: CareerService = Depends(get_career_service)): return delete_entry("experiences", item_id, s)

@router.post("/projects", status_code=201)
def create_project(p: ProjectInput, s: CareerService = Depends(get_career_service)): return s.create("projects", p.model_dump(mode="json"))
@router.put("/projects/{item_id}")
def update_project(item_id: UUID, p: ProjectInput, s: CareerService = Depends(get_career_service)): return not_found(s.update("projects", item_id, p.model_dump(mode="json")))
@router.delete("/projects/{item_id}", status_code=204)
def delete_project(item_id: UUID, s: CareerService = Depends(get_career_service)): return delete_entry("projects", item_id, s)

@router.post("/educations", status_code=201)
def create_education(p: EducationInput, s: CareerService = Depends(get_career_service)): return s.create("educations", p.model_dump(mode="json"))
@router.put("/educations/{item_id}")
def update_education(item_id: UUID, p: EducationInput, s: CareerService = Depends(get_career_service)): return not_found(s.update("educations", item_id, p.model_dump(mode="json")))
@router.delete("/educations/{item_id}", status_code=204)
def delete_education(item_id: UUID, s: CareerService = Depends(get_career_service)): return delete_entry("educations", item_id, s)

@router.post("/certifications", status_code=201)
def create_certification(p: CertificationInput, s: CareerService = Depends(get_career_service)): return s.create("certifications", p.model_dump(mode="json"))
@router.put("/certifications/{item_id}")
def update_certification(item_id: UUID, p: CertificationInput, s: CareerService = Depends(get_career_service)): return not_found(s.update("certifications", item_id, p.model_dump(mode="json")))
@router.delete("/certifications/{item_id}", status_code=204)
def delete_certification(item_id: UUID, s: CareerService = Depends(get_career_service)): return delete_entry("certifications", item_id, s)

@router.post("/awards", status_code=201)
def create_award(p: AwardInput, s: CareerService = Depends(get_career_service)): return s.create("awards", p.model_dump(mode="json"))
@router.put("/awards/{item_id}")
def update_award(item_id: UUID, p: AwardInput, s: CareerService = Depends(get_career_service)): return not_found(s.update("awards", item_id, p.model_dump(mode="json")))
@router.delete("/awards/{item_id}", status_code=204)
def delete_award(item_id: UUID, s: CareerService = Depends(get_career_service)): return delete_entry("awards", item_id, s)

@router.post("/skills", status_code=201)
def create_skill(p: SkillInput, s: CareerService = Depends(get_career_service)): return s.create("skills", p.model_dump(mode="json"))
@router.put("/skills/{item_id}")
def update_skill(item_id: UUID, p: SkillInput, s: CareerService = Depends(get_career_service)): return not_found(s.update("skills", item_id, p.model_dump(mode="json")))
@router.delete("/skills/{item_id}", status_code=204)
def delete_skill(item_id: UUID, s: CareerService = Depends(get_career_service)): return delete_entry("skills", item_id, s)


def delete_entry(section: str, item_id: UUID, service: CareerService) -> Response:
    if not service.delete(section, item_id): raise HTTPException(status_code=404, detail="Career 정보를 찾을 수 없습니다.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
