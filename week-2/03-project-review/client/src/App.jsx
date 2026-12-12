import { useCallback, useEffect, useState } from "react";
import { Layout } from "antd";
import Sidebar, { SECTIONS } from "./components/Sidebar.jsx";
import TopBar from "./components/TopBar.jsx";
import { api } from "./services/api.js";
import { readStored, writeStored } from "./utils/storage.js";
import Overview from "./pages/Overview.jsx";
import Submissions from "./pages/Submissions.jsx";
import SubmissionNew from "./pages/SubmissionNew.jsx";
import SubmissionDetail from "./pages/SubmissionDetail.jsx";
import Rubrics from "./pages/Rubrics.jsx";
import RubricNew from "./pages/RubricNew.jsx";

const COLLAPSE_KEY = "rd-sidebar-collapsed";
const NARROW_QUERY = "(max-width: 899px)";

// Hash routes: #/overview, #/submissions, #/submissions/new, #/submissions/:id, #/rubrics,
// #/rubrics/new, with optional ?query. Everything shown comes from the API, so a refresh on
// any of them rebuilds the same screen.
function parseHash() {
  const [path, query = ""] = window.location.hash.replace(/^#\/?/, "").split("?");
  const [section = "overview", sub] = path.split("/").filter(Boolean);
  const params = Object.fromEntries(new URLSearchParams(query));
  if (section === "submissions" && sub === "new") return { name: "submission-new", section, params };
  if (section === "submissions" && sub) return { name: "submission", section, id: sub, params };
  if (section === "submissions") return { name: "submissions", section, params };
  if (section === "rubrics" && sub === "new") return { name: "rubric-new", section, params };
  if (section === "rubrics") return { name: "rubrics", section, params };
  return { name: "overview", section: "overview", params };
}

const TITLES = {
  overview: "Overview",
  submissions: "Submissions",
  "submission-new": "New submission",
  submission: "Submission",
  rubrics: "Rubrics",
  "rubric-new": "New rubric",
};

function buildCrumbs(route, detail) {
  const items = [{ key: "home", title: "Review Desk", href: "#/overview" }];
  if (route.name === "overview") return [...items, { key: "page", title: "Overview" }];
  const sectionLabel = SECTIONS.find((item) => item.key === route.section)?.label;
  const deep = route.name !== route.section;
  items.push(deep ? { key: "section", title: sectionLabel, href: `#/${route.section}` } : { key: "section", title: sectionLabel });
  if (route.name === "submission") items.push({ key: "detail", title: detail || "Loading…" });
  else if (deep) items.push({ key: "detail", title: TITLES[route.name] });
  return items;
}

function useNarrow() {
  const [narrow, setNarrow] = useState(() => window.matchMedia?.(NARROW_QUERY).matches ?? false);
  useEffect(() => {
    const query = window.matchMedia?.(NARROW_QUERY);
    if (!query) return undefined;
    const onChange = () => setNarrow(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return narrow;
}

// Wide screens remember the user's choice. Below 900px the rail starts collapsed and
// expanding it there is temporary, so a phone-sized window never inherits a wide layout.
function useSidebarCollapse(narrow) {
  const [preferred, setPreferred] = useState(() => readStored(COLLAPSE_KEY) === "true");
  const [narrowExpanded, setNarrowExpanded] = useState(false);

  useEffect(() => setNarrowExpanded(false), [narrow]);

  const collapsed = narrow ? !narrowExpanded : preferred;
  const toggle = useCallback(() => {
    if (narrow) {
      setNarrowExpanded((value) => !value);
      return;
    }
    setPreferred((value) => {
      writeStored(COLLAPSE_KEY, String(!value));
      return !value;
    });
  }, [narrow]);

  return [collapsed, toggle];
}

export default function App() {
  const [route, setRoute] = useState(parseHash);
  const [detail, setDetail] = useState("");
  const [counts, setCounts] = useState(null);
  const [health, setHealth] = useState(null);
  const narrow = useNarrow();
  const [collapsed, toggleCollapsed] = useSidebarCollapse(narrow);

  const refreshCounts = useCallback(async () => {
    try {
      setCounts(await api.getOverview());
    } catch {
      // The sidebar simply shows no counts; each page reports its own load errors.
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHash());
      setDetail("");
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    refreshCounts();
    api.health().then(setHealth, () => setHealth({ db: "down" }));
  }, [route, refreshCounts]);

  useEffect(() => {
    document.title = `${route.name === "submission" && detail ? detail : TITLES[route.name]} · Review Desk`;
  }, [route.name, detail]);

  const navigate = useCallback((hash) => {
    if (window.location.hash === hash) setRoute(parseHash());
    else window.location.hash = hash;
    window.scrollTo({ top: 0 });
  }, []);

  const shared = { navigate, refreshCounts, params: route.params };
  // Keyed by the full hash so moving between two submissions starts each screen fresh.
  const pageKey = `${route.name}:${route.id ?? ""}`;

  return (
    <Layout className="shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Sidebar section={route.section} counts={counts} onNavigate={navigate} collapsed={collapsed} />
      <Layout className="content-layout">
        <TopBar
          crumbs={buildCrumbs(route, detail)}
          health={health}
          collapsed={collapsed}
          narrow={narrow}
          onToggleSidebar={toggleCollapsed}
        />
        <Layout.Content className="main" id="main" tabIndex={-1}>
          <div className="main-inner" key={pageKey}>
            {route.name === "overview" && <Overview {...shared} />}
            {route.name === "submissions" && <Submissions {...shared} />}
            {route.name === "submission-new" && <SubmissionNew {...shared} />}
            {route.name === "submission" && <SubmissionDetail {...shared} id={route.id} onTitle={setDetail} />}
            {route.name === "rubrics" && <Rubrics {...shared} />}
            {route.name === "rubric-new" && <RubricNew {...shared} />}
          </div>
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
