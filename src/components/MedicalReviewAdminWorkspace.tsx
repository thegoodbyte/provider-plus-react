import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Select } from "antd";
import {
  Search,
  Link as LinkIcon,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";
import { MedicalReviewRequest } from "../types";
import { medicalReviewRequestsApi, usersApi } from "../services/api";
import { User } from "../services/usersApi";
import { useAuth } from "../context/AuthContext";
import AppleButton from "./AppleButton";
import { Card } from "./ui";
import { apiErrorMessage } from "../utils/apiErrorMessage";
import MedicalReviewWorkspaceActions from "./MedicalReviewWorkspaceActions";
import MedicalReviewAdminDetail from "./MedicalReviewAdminDetail";
import {
  assigneeName,
  clientName,
  clientNumber,
  detailedStatus,
  displayTime,
  documentTitle,
  matchesWorkspaceSearch,
  methodLabels,
  methodOf,
  outcomeLabels,
  outcomeOf,
  recordId,
  retreatLabel,
  sentTime,
  workspaceCounts,
  ReviewMethod,
  ReviewOutcome,
} from "./medicalReviewWorkspace";
import "./MedicalReviewAdminWorkspace.css";
const base = "/admin/medical-review-requests";
const outcomeHelp = {
  all: "Everything submitted",
  pending: "Not sent · awaiting · to confirm",
  approved: "OK and OK with caution",
  info: "Waiting on the client",
  declined: "Declined and won’t do",
  other: "Other recorded lifecycle states",
};
export default function MedicalReviewAdminWorkspace() {
  const { user } = useAuth(),
    { id } = useParams(),
    location = useLocation(),
    navigate = useNavigate();
  const params = new URLSearchParams(location.search),
    search = params.get("q") || "",
    method = params.get("method") || "all",
    outcome = params.get("outcome") || "all",
    retreat = params.get("retreat") || "",
    page = Math.max(1, Number(params.get("page") || 1) || 1),
    selectedId = id || params.get("review") || "";
  const [rows, setRows] = useState<MedicalReviewRequest[]>([]),
    [selected, setSelected] = useState<MedicalReviewRequest | null>(null),
    [advisors, setAdvisors] = useState<User[]>([]),
    [error, setError] = useState(""),
    [detailError, setDetailError] = useState(""),
    [loading, setLoading] = useState(true),
    [detailLoading, setDetailLoading] = useState(false),
    [attempt, setAttempt] = useState(0);
  const mainScroll = useRef(0);
  const queueRef = useRef<HTMLDivElement>(null),
    [scroll, setScroll] = useState(0);
  const update = (key: string, value: string) => {
    const p = new URLSearchParams(location.search);
    value ? p.set(key, value) : p.delete(key);
    p.delete("page");
    navigate({ pathname: base, search: p.toString() }, { replace: true });
  };
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    medicalReviewRequestsApi
      .getWorkspace()
      .then((r) => {
        if (active) setRows(r.data);
      })
      .catch((e) => {
        if (active)
          setError(apiErrorMessage(e, "Could not load medical reviews"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    usersApi
      .findAll()
      .then((r) => {
        if (active)
          setAdvisors(
            r.data.filter(
              (a: any) =>
                a.isActive !== false &&
                ["admin", "medical_staff", "medical_advisor"].includes(a.role),
            ),
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [attempt]);
  useEffect(() => {
    if (!selectedId) {
      setSelected(null);
      return;
    }
    let active = true;
    setSelected((old) => (old?._id === selectedId ? old : null));
    setDetailError("");
    setDetailLoading(true);
    medicalReviewRequestsApi
      .getOne(selectedId, { suppressGlobalError: true })
      .then((r) => {
        if (active) setSelected(r.data);
      })
      .catch((e) => {
        if (active)
          setDetailError(apiErrorMessage(e, "Could not load this review"));
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId, attempt]);
  useEffect(() => {
    const main = document.getElementById("workspace-content");
    if (main) main.scrollTop = selectedId ? 0 : mainScroll.current;
  }, [selectedId]);
  useEffect(() => {
    if (!selectedId && queueRef.current) queueRef.current.scrollTop = scroll;
  }, [selectedId, scroll]);
  const saved = (r: MedicalReviewRequest) => {
    setSelected((old) => (old?._id === r._id ? { ...old, ...r } : old));
    setRows((old) =>
      old.map((row) => (row._id === r._id ? { ...row, ...r } : row)),
    );
  };
  const scoped = useMemo(
    () =>
      rows.filter(
        (r) =>
          matchesWorkspaceSearch(r, search) &&
          (!retreat || recordId(r.retreatId) === retreat),
      ),
    [rows, search, retreat],
  );
  const counts = workspaceCounts(scoped),
    outcomeCounts = workspaceCounts(
      scoped.filter((r) => method === "all" || methodOf(r) === method),
    ).outcomes,
    methodCounts = workspaceCounts(
      scoped.filter((r) => outcome === "all" || outcomeOf(r) === outcome),
    ).methods;
  const filtered = scoped
    .filter(
      (r) =>
        (method === "all" || methodOf(r) === method) &&
        (outcome === "all" || outcomeOf(r) === outcome),
    )
    .sort(
      (a, b) =>
        +new Date(b.requestedAt || b.createdAt || 0) -
          +new Date(a.requestedAt || a.createdAt || 0) ||
        Number(b.display_id || 0) - Number(a.display_id || 0),
    );
  const pages = Math.max(1, Math.ceil(filtered.length / 25)),
    safePage = Math.min(page, pages),
    visible = filtered.slice((safePage - 1) * 25, safePage * 25);
  const retreats = Array.from(
    new Map(
      rows
        .filter((r) => r.retreatId)
        .map((r) => [
          recordId(r.retreatId),
          { value: recordId(r.retreatId), label: retreatLabel(r) },
        ]),
    ).values(),
  );
  const backParams = new URLSearchParams(location.search);
  backParams.delete("review");
  const backHref = base + (backParams.size ? "?" + backParams.toString() : "");
  const open = (r: MedicalReviewRequest) => {
    mainScroll.current =
      document.getElementById("workspace-content")?.scrollTop || 0;
    if (queueRef.current) setScroll(queueRef.current.scrollTop);
    const p = new URLSearchParams(location.search);
    p.set("review", r._id!);
    navigate({ pathname: base, search: p.toString() });
  };
  const Badge = ({ request }: { request: MedicalReviewRequest }) => (
    <span
      className={`mr-badge mr-status-${request.status} ${request.advisorAnswer && outcomeOf(request) === "pending" ? "mr-confirm" : ""}`}
    >
      {detailedStatus(request)}
    </span>
  );
  const Method = ({ request }: { request: MedicalReviewRequest }) => {
    const m = methodOf(request),
      Icon =
        m === "whatsapp"
          ? MessageCircle
          : m === "review_link"
            ? LinkIcon
            : ShieldCheck;
    return (
      <span className={`mr-badge mr-method-${m}`}>
        {m !== "not_routed" && <Icon size={15} aria-hidden="true" />}
        {methodLabels[m]}
      </span>
    );
  };
  return (
    <div
      className={`mr-workspace ${selectedId ? "mr-has-selection" : ""} ${id ? "mr-detail-only" : ""}`}
    >
      <div className="mr-queue" ref={queueRef}>
        <header className="mr-workspace-header">
          <div>
            <h1>Medical reviews</h1>
            <p>
              Every submitted medical document, how it is being reviewed, and
              where it stands.
            </p>
          </div>
          <div className="mr-search-controls">
            <label className="mr-search">
              <Search size={19} aria-hidden="true" />
              <input
                aria-label="Search medical reviews"
                placeholder="Search client, MRR #, booking"
                value={search}
                onChange={(e) => update("q", e.target.value)}
              />
            </label>
            <Select
              showSearch
              allowClear
              aria-label="Filter medical reviews by retreat"
              placeholder="All retreats"
              optionFilterProp="label"
              options={retreats}
              value={retreat || undefined}
              onChange={(v) => update("retreat", v || "")}
            />
          </div>
        </header>
        <div className="mr-outcomes" role="group" aria-label="Review outcomes">
          {(
            [
              "all",
              "pending",
              "approved",
              "info",
              "declined",
              ...(counts.outcomes.other ? ["other"] : []),
            ] as const
          ).map((k) => (
            <AppleButton
              key={k}
              variant="secondary"
              aria-pressed={outcome === k}
              onClick={() => update("outcome", k === "all" ? "" : k)}
            >
              <span>
                {k === "all"
                  ? "All reviews"
                  : outcomeLabels[k as ReviewOutcome]}
              </span>
              <strong>{outcomeCounts[k]}</strong>
              <small>{outcomeHelp[k as keyof typeof outcomeHelp]}</small>
            </AppleButton>
          ))}
        </div>
        <Card className="mr-queue-card">
          <div className="mr-method-bar">
            <div
              className="mr-methods"
              role="group"
              aria-label="Review methods"
            >
              {["all", "not_routed", "whatsapp", "review_link", "direct"].map(
                (m) => (
                  <AppleButton
                    key={m}
                    variant="ghost"
                    aria-pressed={method === m}
                    onClick={() => update("method", m === "all" ? "" : m)}
                  >
                    {m === "all"
                      ? "All methods"
                      : methodLabels[m as ReviewMethod]}{" "}
                    <span>{methodCounts[m]}</span>
                  </AppleButton>
                ),
              )}
            </div>
            <p>Showing {filtered.length} · newest first</p>
          </div>
          <p className="mr-count-scope">
            Counts match search and retreat; each group also respects the other
            selected filter.
          </p>
          {error ? (
            <div role="alert">
              {error}
              <AppleButton
                variant="secondary"
                onClick={() => setAttempt((v) => v + 1)}
              >
                Retry medical reviews
              </AppleButton>
            </div>
          ) : loading ? (
            <p role="status">Loading medical reviews…</p>
          ) : (
            <>
              <div className="mr-table-scroll">
                <table className="mr-table">
                  <thead>
                    <tr>
                      {[
                        "MRR",
                        "Client",
                        "Document",
                        "Retreat",
                        "Method",
                        "Status",
                        "Assigned to",
                        "Sent",
                        "Decided",
                        "Actions",
                      ].map((t) => (
                        <th key={t} scope="col">
                          {t}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((r) => (
                      <tr key={r._id} aria-selected={r._id === selectedId}>
                        <td>
                          <AppleButton
                            variant="ghost"
                            onClick={() => open(r)}
                            aria-label={`Open MRR ${r.display_id}`}
                          >
                            #{r.display_id || "—"}
                          </AppleButton>
                        </td>
                        <td>
                          <Link to={`/admin/medical/${recordId(r.clientId)}`}>
                            {clientName(r)}
                          </Link>
                          <small>
                            Client #{clientNumber(r) || "—"}
                            {r.bookingContext && (
                              <>
                                {" "}
                                ·{" "}
                                <Link
                                  to={`/admin/bookings/${r.bookingContext.id}`}
                                >
                                  Booking #{r.bookingContext.number || "—"}
                                </Link>
                              </>
                            )}
                          </small>
                        </td>
                        <td>
                          <AppleButton
                            variant="ghost"
                            className="mr-document-link"
                            title={documentTitle(r)}
                            onClick={() => open(r)}
                          >
                            {documentTitle(r)}
                          </AppleButton>
                          <small>
                            {
                              (r.artifactIds || []).flatMap((a) =>
                                typeof a === "object" ? a.files || [] : [],
                              ).length
                            }{" "}
                            files
                            {r.languages?.length
                              ? " · " + r.languages.join(", ")
                              : ""}
                          </small>
                        </td>
                        <td>{retreatLabel(r)}</td>
                        <td>
                          <Method request={r} />
                        </td>
                        <td>
                          <Badge request={r} />
                        </td>
                        <td>{assigneeName(r)}</td>
                        <td>{displayTime(sentTime(r))}</td>
                        <td>{displayTime(r.reviewedAt)}</td>
                        <td>
                          <MedicalReviewWorkspaceActions
                            request={r}
                            advisors={advisors}
                            onSaved={saved}
                            onOpen={() => open(r)}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mr-review-cards">
                {visible.map((r) => (
                  <div key={r._id} className="mr-review-card-wrapper">
                    <AppleButton
                      variant="secondary"
                      className="mr-review-card"
                      onClick={() => open(r)}
                      aria-label={`Open MRR ${r.display_id}`}
                      aria-pressed={r._id === selectedId}
                    >
                      <div>
                        <strong>{clientName(r)}</strong>
                        <small>#{r.display_id}</small>
                      </div>
                      <p>
                        {documentTitle(r)} · {retreatLabel(r)}
                      </p>
                      <div>
                        <Method request={r} />
                        <Badge request={r} />
                      </div>
                      <p>
                        {assigneeName(r)} ·{" "}
                        {sentTime(r)
                          ? "sent " + displayTime(sentTime(r))
                          : "Not sent"}
                      </p>
                    </AppleButton>
                    <MedicalReviewWorkspaceActions
                      request={r}
                      advisors={advisors}
                      onSaved={saved}
                      onOpen={() => open(r)}
                    />
                  </div>
                ))}
              </div>
              {!filtered.length && (
                <div className="mr-empty">
                  <h2>No matching reviews</h2>
                  <p>Try another method, outcome, client or retreat.</p>
                  <AppleButton
                    variant="secondary"
                    onClick={() => navigate(base, { replace: true })}
                  >
                    Clear filters
                  </AppleButton>
                </div>
              )}
              <footer className="mr-pagination">
                <span>
                  Page {safePage} of {pages} · {filtered.length} reviews
                </span>
                <AppleButton
                  variant="secondary"
                  disabled={safePage === 1}
                  onClick={() => {
                    const p = new URLSearchParams(location.search);
                    p.set("page", String(safePage - 1));
                    navigate({ search: p.toString() });
                  }}
                >
                  Previous
                </AppleButton>
                <AppleButton
                  variant="secondary"
                  disabled={safePage === pages}
                  onClick={() => {
                    const p = new URLSearchParams(location.search);
                    p.set("page", String(safePage + 1));
                    navigate({ search: p.toString() });
                  }}
                >
                  Next
                </AppleButton>
              </footer>
            </>
          )}
        </Card>
        <div className="mr-action-row mr-secondary-tools">
          <Link to={base + "?view=tools"}>
            Packets and advanced queue tools
          </Link>
          <Link to={base + "/new"}>New medical review</Link>
          <AppleButton variant="ghost" onClick={() => setAttempt((v) => v + 1)}>
            Refresh reviews
          </AppleButton>
        </div>
      </div>
      {selectedId && (
        <div className="mr-detail-pane">
          {detailError ? (
            <div role="alert">
              {detailError}
              <Link to={backHref}>Back to reviews</Link>
              <AppleButton
                variant="secondary"
                onClick={() => setAttempt((v) => v + 1)}
              >
                Retry review
              </AppleButton>
            </div>
          ) : !selected ? (
            <p role="status">Loading review…</p>
          ) : (
            <MedicalReviewAdminDetail
              key={selected._id}
              request={{
                ...rows.find((r) => r._id === selected._id),
                ...selected,
              }}
              advisors={advisors}
              role={user?.role || ""}
              onSaved={saved}
              onRefresh={() => setAttempt((v) => v + 1)}
              backHref={backHref}
            />
          )}
        </div>
      )}
    </div>
  );
}
