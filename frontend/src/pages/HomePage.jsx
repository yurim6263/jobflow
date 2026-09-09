// 취업 준비 현황과 오늘 할 일·예정 일정·최근 활동을 한눈에 보여주는 Dashboard입니다.

import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Badge from "../components/ui/Badge.jsx";
import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import { ErrorState, LoadingState } from "../components/ui/PageState.jsx";
import { useAuth } from "../contexts/AuthContext.jsx";
import { usePageHeader } from "../contexts/PageHeaderContext.jsx";
import {
  documentStatusLabels,
  documentStatusTones,
  documentTypeLabels,
} from "../data/documentOptions.js";
import {
  interviewStageLabels,
  interviewStatusLabels,
  interviewStatusTones,
} from "../data/interviewOptions.js";
import { getDashboardSummary, updateTodo } from "../services/api.js";

const stageLabels = {
  preparing: "지원 준비",
  applied: "지원 완료",
  screening: "서류 심사",
  interview: "면접",
  completed: "최종 결과",
};
const priorityLabels = { high: "높음", medium: "보통", low: "낮음" };
const priorityTones = { high: "danger", medium: "warning", low: "default" };
const sourceLabels = {
  job: "공고 마감",
  application: "지원 일정",
  todo: "할 일",
  personal: "개인 일정",
  interview: "면접 일정",
};

function formatDateTime(value) {
  return new Intl.DateTimeFormat("ko-KR", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function DashboardMore({ total, shown, to }) {
  const remaining = Math.max((total || 0) - shown, 0);
  if (!remaining) return null;
  return (
    <Link className="dashboard-more" to={to}>
      + {remaining}개 더보기
    </Link>
  );
}

function HomePage() {
  const { session, profile, user } = useAuth();
  const token = session?.access_token;
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionId, setActionId] = useState(null);
  usePageHeader("홈");
  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      setData(await getDashboardSummary(token));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [token]);
  useEffect(() => {
    load();
  }, [load]);
  async function completeTodo(todo) {
    setActionId(todo.id);
    try {
      await updateTodo(token, todo.id, { is_completed: true });
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setActionId(null);
    }
  }
  if (loading)
    return (
      <Card>
        <LoadingState message="Dashboard를 불러오는 중입니다." />
      </Card>
    );
  if (error && !data)
    return (
      <Card>
        <ErrorState
          message={error}
          action={<Button onClick={load}>다시 시도</Button>}
        />
      </Card>
    );
  const nickname =
    profile?.display_name || user?.user_metadata?.display_name || user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email;
  const summaryCards = [
    ["관리 중인 공고", data.counts.jobs, "/jobs", "저장한 채용공고"],
    [
      "진행 중인 지원",
      data.counts.active_applications,
      "/applications",
      "최종 결과 전 지원",
    ],
    [
      "미완료 할 일",
      data.counts.incomplete_todos,
      "/todos",
      "완료하지 않은 할 일",
    ],
    [
      "예정된 면접",
      data.counts.upcoming_interviews,
      "/interview",
      "앞으로 진행할 면접",
    ],
  ];
  return (
    <section className="dashboard">
      <div className="dashboard-welcome">
        <div>
          <h1>{nickname} 님의 취업 준비 현황</h1>
          <p>오늘 할 일과 지원 진행 상황을 확인해보세요.</p>
        </div>
        <div className="dashboard-quick-actions">
          <Button variant="secondary" onClick={() => navigate("/jobs")}>
            공고 등록
          </Button>
          <Button variant="secondary" onClick={() => navigate("/todos")}>
            할 일 등록
          </Button>
          <Button variant="secondary" onClick={() => navigate("/calendar")}>
            일정 등록
          </Button>
          <Button onClick={() => navigate("/interview")}>면접 등록</Button>
        </div>
      </div>
      {error && <p className="form-error">{error}</p>}
      <div className="dashboard-summary">
        {summaryCards.map(([label, value, route, description]) => (
          <Link className="card dashboard-stat" to={route} key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
            <small>{description}</small>
          </Link>
        ))}
      </div>
      <div className="dashboard-grid">
        <Card
          className="dashboard-content-card"
          title="오늘의 할 일"
          action={
            <Link className="text-link" to="/todos">
              전체 보기
            </Link>
          }
        >
          {data.today_todos.length === 0 ? (
            <p className="dashboard-empty">
              오늘 마감인 미완료 할 일이 없습니다.
            </p>
          ) : (
            <div className="dashboard-list">
              {data.today_todos.slice(0, 2).map((todo) => (
                <div className="dashboard-todo" key={todo.id}>
                  <button
                    type="button"
                    className="todo-check"
                    disabled={actionId === todo.id}
                    onClick={() => completeTodo(todo)}
                    aria-label="완료 처리"
                  />
                  <div>
                    <strong>{todo.title}</strong>
                    <span>{formatDateTime(todo.due_at)}</span>
                  </div>
                  <Badge tone={priorityTones[todo.priority]}>
                    {priorityLabels[todo.priority]}
                  </Badge>
                </div>
              ))}
            </div>
          )}
          <DashboardMore
            total={data.list_counts?.today_todos ?? data.today_todos.length}
            shown={Math.min(data.today_todos.length, 2)}
            to="/todos"
          />
        </Card>
        <Card
          className="dashboard-content-card"
          title="예정 일정"
          action={
            <Link className="text-link" to="/calendar">
              Calendar 보기
            </Link>
          }
        >
          {data.upcoming_events.length === 0 ? (
            <p className="dashboard-empty">7일 이내 예정된 일정이 없습니다.</p>
          ) : (
            <div className="dashboard-list">
              {data.upcoming_events.slice(0, 2).map((event) => (
                <button
                  type="button"
                  className="dashboard-event"
                  key={event.id}
                  onClick={() => navigate(event.route || "/calendar")}
                >
                  <i
                    className={`calendar-dot calendar-dot--${event.source_type}`}
                  />
                  <div>
                    <strong>{event.title}</strong>
                    <span>
                      {formatDateTime(event.start_at)} ·{" "}
                      {sourceLabels[event.source_type]}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
          <DashboardMore
            total={data.list_counts?.upcoming_events ?? data.upcoming_events.length}
            shown={Math.min(data.upcoming_events.length, 2)}
            to="/calendar"
          />
        </Card>
        <Card
          className="dashboard-content-card"
          title="지원 현황"
          action={
            <Link className="text-link" to="/applications">
              지원 현황
            </Link>
          }
        >
          <div className="dashboard-stages">
            {Object.entries(stageLabels).map(([stage, label]) => (
              <div key={stage}>
                <span>{label}</span>
                <strong>{data.application_stage_counts[stage] || 0}</strong>
              </div>
            ))}
          </div>
          {data.recent_applications.length > 0 && (
            <div className="dashboard-recent">
              {data.recent_applications.slice(0, 1).map((application) => (
                <Link
                  to={`/applications/${application.id}`}
                  key={application.id}
                >
                  <strong>{application.company_name}</strong>
                  <span>
                    {application.position} ·{" "}
                    {stageLabels[application.current_stage]}
                  </span>
                </Link>
              ))}
            </div>
          )}
          <DashboardMore
            total={data.list_counts?.applications ?? data.recent_applications.length}
            shown={Math.min(data.recent_applications.length, 1)}
            to="/applications"
          />
        </Card>
        <Card
          className="dashboard-content-card"
          title={`즐겨찾기 공고 ${data.counts.favorites}`}
          action={
            <Link className="text-link" to="/jobs">
              공고 보기
            </Link>
          }
        >
          {data.favorite_jobs.length === 0 ? (
            <p className="dashboard-empty">즐겨찾기한 공고가 없습니다.</p>
          ) : (
            <div className="dashboard-recent">
              {data.favorite_jobs.slice(0, 2).map((job) => (
                <Link to={`/jobs/${job.id}`} key={job.id}>
                  <strong>★ {job.company_name}</strong>
                  <span>
                    {job.position} ·{" "}
                    {job.deadline ? `마감 ${job.deadline}` : "마감일 미정"}
                  </span>
                </Link>
              ))}
            </div>
          )}
          <DashboardMore
            total={data.list_counts?.favorite_jobs ?? data.counts.favorites}
            shown={Math.min(data.favorite_jobs.length, 2)}
            to="/jobs"
          />
        </Card>
        <Card
          className="dashboard-content-card"
          title="최근 면접"
          action={
            <Link className="text-link" to="/interview">
              면접 관리
            </Link>
          }
        >
          {data.recent_interviews.length === 0 ? (
            <p className="dashboard-empty">등록된 면접 기록이 없습니다.</p>
          ) : (
            <div className="dashboard-recent">
              {data.recent_interviews.slice(0, 2).map((interview) => (
                <Link to={`/interview/${interview.id}`} key={interview.id}>
                  <div>
                    <strong>
                      {interview.application?.company_name || "연결된 회사"}
                    </strong>
                    <Badge tone={interviewStatusTones[interview.status]}>
                      {interviewStatusLabels[interview.status]}
                    </Badge>
                  </div>
                  <span>
                    {interview.application?.position} ·{" "}
                    {interviewStageLabels[interview.stage]} ·{" "}
                    {formatDateTime(interview.interview_at)}
                  </span>
                </Link>
              ))}
            </div>
          )}
          <DashboardMore
            total={data.list_counts?.interviews ?? data.recent_interviews.length}
            shown={Math.min(data.recent_interviews.length, 2)}
            to="/interview"
          />
        </Card>
        <Card
          className="dashboard-content-card"
          title="최근 문서"
          action={
            <Link className="text-link" to="/documents">
              문서 관리
            </Link>
          }
        >
          {data.recent_documents.length === 0 ? (
            <p className="dashboard-empty">등록된 문서가 없습니다.</p>
          ) : (
            <div className="dashboard-recent">
              {data.recent_documents.slice(0, 2).map((document) => (
                <Link to={`/documents/${document.id}`} key={document.id}>
                  <div>
                    <strong>{document.title}</strong>
                    <Badge tone={documentStatusTones[document.status]}>
                      {documentStatusLabels[document.status]}
                    </Badge>
                  </div>
                  <span>
                    {documentTypeLabels[document.document_type]} ·{" "}
                    {new Date(document.updated_at).toLocaleDateString("ko-KR")}{" "}
                    수정
                  </span>
                </Link>
              ))}
            </div>
          )}
          <DashboardMore
            total={data.list_counts?.documents ?? data.recent_documents.length}
            shown={Math.min(data.recent_documents.length, 2)}
            to="/documents"
          />
        </Card>
      </div>
    </section>
  );
}

export default HomePage;
