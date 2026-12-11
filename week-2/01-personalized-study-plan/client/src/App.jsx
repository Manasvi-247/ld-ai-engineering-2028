import { useCallback, useEffect, useState } from "react";
import { Layout, Menu, Typography } from "antd";
import { BookOpenIcon, ChatCircleIcon, HouseIcon, ListChecksIcon } from "@phosphor-icons/react";
import { api } from "./services/api.js";
import { colors } from "./theme.js";
import Dashboard from "./pages/Dashboard.jsx";
import Goals from "./pages/Goals.jsx";
import Plans from "./pages/Plans.jsx";
import Assistant from "./pages/Assistant.jsx";

const PAGES = [
  { key: "dashboard", label: "Dashboard", Icon: HouseIcon },
  { key: "goals", label: "Goals", Icon: ListChecksIcon },
  { key: "plans", label: "Plans", Icon: BookOpenIcon },
  { key: "assistant", label: "Assistant", Icon: ChatCircleIcon },
];

function pageFromHash() {
  const key = window.location.hash.replace("#/", "");
  return PAGES.some((page) => page.key === key) ? key : "dashboard";
}

export default function App() {
  const [page, setPage] = useState(pageFromHash);
  const [goals, setGoals] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [navCollapsed, setNavCollapsed] = useState(false);

  const reload = useCallback(async () => {
    try {
      const [nextGoals, nextPlans] = await Promise.all([api("/goals"), api("/plans")]);
      setGoals(nextGoals);
      setPlans(nextPlans);
      setLoadError("");
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    const onHashChange = () => setPage(pageFromHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const [focus, setFocus] = useState(null);

  const navigate = useCallback((key) => {
    setPage(key);
    window.location.hash = `#/${key}`;
  }, []);

  // Dashboard rows open Plans with a plan highlighted or a goal pre-selected.
  const openOnPlans = useCallback(
    (kind, id) => {
      setFocus({ kind, id, at: Date.now() });
      navigate("plans");
    },
    [navigate],
  );

  const data = { goals, plans, loading, loadError, reload, navigate };

  // Pages stay mounted while hidden so an open plan preview survives a trip to Goals;
  // that is how a student (or the demo) edits a goal and then sees the 409 on save.
  return (
    <Layout style={{ minHeight: "100vh" }}>
      <Layout.Sider
        width={208}
        breakpoint="md"
        collapsedWidth={0}
        onCollapse={setNavCollapsed}
        zeroWidthTriggerStyle={{ top: 20 }}
        style={{ position: "sticky", top: 0, height: "100vh", zIndex: 2 }}
      >
        <div
          hidden={navCollapsed}
          style={{ display: "flex", flexDirection: "column", height: "100%", padding: "18px 10px" }}
        >
          <div style={{ padding: "0 10px 18px" }}>
            <div style={{ color: colors.surface, fontWeight: 700, fontSize: 18, letterSpacing: "-0.01em" }}>
              StudyPilot <span style={{ fontWeight: 500, color: colors.sidebarText }}>AI</span>
            </div>
            <Typography.Text style={{ color: colors.sidebarMuted, fontSize: 11, letterSpacing: "0.06em" }}>
              STUDENT WORKSPACE
            </Typography.Text>
          </div>
          <Menu
            theme="dark"
            mode="inline"
            selectedKeys={[page]}
            onClick={({ key }) => navigate(key)}
            style={{ border: 0 }}
            items={PAGES.map(({ key, label, Icon }) => ({
              key,
              label,
              icon: <Icon size={18} weight={page === key ? "fill" : "regular"} aria-hidden />,
            }))}
          />
          <div
            style={{
              marginTop: "auto",
              padding: "0 10px",
              color: colors.sidebarMuted,
              fontSize: 11,
              letterSpacing: "0.06em",
            }}
          >
            WEEK 2 · MERN
          </div>
        </div>
      </Layout.Sider>
      <Layout.Content
        style={{ padding: `24px clamp(16px, 3vw, 32px) 48px ${navCollapsed ? "56px" : "clamp(16px, 3vw, 32px)"}` }}
      >
        <div style={{ maxWidth: 1080, margin: "0 auto" }}>
          <div hidden={page !== "dashboard"}>
            <Dashboard {...data} onOpenPlan={(id) => openOnPlans("plan", id)} onOpenGoal={(id) => openOnPlans("goal", id)} />
          </div>
          <div hidden={page !== "goals"}>
            <Goals {...data} />
          </div>
          <div hidden={page !== "plans"}>
            <Plans {...data} focus={focus} />
          </div>
          <div hidden={page !== "assistant"}>
            <Assistant />
          </div>
        </div>
      </Layout.Content>
    </Layout>
  );
}
