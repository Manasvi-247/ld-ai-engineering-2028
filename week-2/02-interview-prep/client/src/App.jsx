import { useCallback, useEffect, useRef, useState } from "react";
import { Layout } from "antd";
import Sidebar, { PAGES } from "./components/Sidebar.jsx";
import TopBar from "./components/TopBar.jsx";
import { api } from "./services/api.js";
import { readStored, writeStored } from "./utils/storage.js";
import Overview from "./pages/Overview.jsx";
import Profiles from "./pages/Profiles.jsx";
import Practice from "./pages/Practice.jsx";
import History from "./pages/History.jsx";

const COLLAPSE_KEY = "ip-sidebar-collapsed";
const PROFILE_KEY = "ip-last-profile";
const NARROW_QUERY = "(max-width: 899px)";

// Routes look like #/practice?profile=<id>&q=3 so a refresh lands on the same view.
// `nav` counts real navigations (links, Back, sidebar). Pages re-read the URL only when it
// changes, so the URL updates they make themselves never feed back into their own state.
let navCount = 0;
function parseHash(isNavigation = false) {
  if (isNavigation) navCount += 1;
  const [path, query = ""] = window.location.hash.replace(/^#\/?/, "").split("?");
  const page = PAGES.some((item) => item.key === path) ? path : "overview";
  return { page, params: Object.fromEntries(new URLSearchParams(query)), nav: navCount };
}

function toHash(page, params = {}) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value !== undefined && value !== "")).toString();
  return `#/${page}${query ? `?${query}` : ""}`;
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
  const [details, setDetails] = useState({});
  const [profiles, setProfiles] = useState([]);
  const [profilesLoading, setProfilesLoading] = useState(true);
  const [profilesError, setProfilesError] = useState("");
  const [lastProfileId, setLastProfileId] = useState(() => readStored(PROFILE_KEY) ?? "");
  const narrow = useNarrow();
  const [collapsed, toggleCollapsed] = useSidebarCollapse(narrow);
  // Last params per page, so the sidebar returns to Practice on the same question.
  const lastParams = useRef({ [route.page]: route.params });

  const reloadProfiles = useCallback(async () => {
    try {
      setProfiles(await api.listProfiles());
      setProfilesError("");
    } catch (error) {
      setProfilesError(error.message);
    } finally {
      setProfilesLoading(false);
    }
  }, []);

  useEffect(() => {
    reloadProfiles();
  }, [reloadProfiles]);

  useEffect(() => {
    const onHashChange = () => setRoute(parseHash(true));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    lastParams.current[route.page] = route.params;
  }, [route]);

  const navigate = useCallback((page, params) => {
    const hash = toHash(page, params ?? lastParams.current[page] ?? {});
    if (window.location.hash === hash) setRoute(parseHash(true));
    else window.location.hash = hash;
    window.scrollTo({ top: 0 });
  }, []);

  // Pages report their selection here; the URL is replaced (not pushed) so Back stays useful.
  const onRouteState = useCallback((page, params, detail) => {
    const hash = toHash(page, params);
    if (parseHash().page === page && window.location.hash !== hash) {
      window.history.replaceState(null, "", hash);
      setRoute(parseHash());
    }
    setDetails((current) => (current[page] === detail ? current : { ...current, [page]: detail }));
    if (params.profile) {
      setLastProfileId(params.profile);
      writeStored(PROFILE_KEY, params.profile);
    }
  }, []);

  useEffect(() => {
    const label = PAGES.find((item) => item.key === route.page)?.label;
    document.title = `${label} · Interview Prep`;
  }, [route.page]);

  const routeProfileId = ["practice", "history"].includes(route.page) ? route.params.profile : "";
  const currentProfile =
    profiles.find((item) => item._id === (routeProfileId || lastProfileId)) ?? (routeProfileId ? undefined : profiles[0]);

  const shared = { profiles, profilesLoading, profilesError, reloadProfiles, navigate, lastProfileId, onRouteState };
  const paramsFor = (page) => (route.page === page ? { ...route.params, nav: route.nav } : null);

  // Pages stay mounted while hidden so a half-written answer survives a trip to History.
  return (
    <Layout className="shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Sidebar page={route.page} onNavigate={navigate} collapsed={collapsed} />
      <Layout className="content-layout">
        <TopBar
          route={route}
          detail={details[route.page]}
          profiles={profiles}
          profilesLoading={profilesLoading}
          currentProfile={currentProfile}
          collapsed={collapsed}
          narrow={narrow}
          onToggleSidebar={toggleCollapsed}
          onNavigate={navigate}
        />
        <Layout.Content className="main" id="main" tabIndex={-1}>
          <div className="main-inner">
            <div hidden={route.page !== "overview"}>
              <Overview {...shared} active={route.page === "overview"} />
            </div>
            <div hidden={route.page !== "profiles"}>
              <Profiles {...shared} active={route.page === "profiles"} />
            </div>
            <div hidden={route.page !== "practice"}>
              <Practice {...shared} active={route.page === "practice"} params={paramsFor("practice")} />
            </div>
            <div hidden={route.page !== "history"}>
              <History {...shared} active={route.page === "history"} params={paramsFor("history")} />
            </div>
          </div>
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
