import { useEffect, useLayoutEffect, useRef } from "react";
import { BrowserRouter, Link, Route, Routes, useLocation } from "react-router-dom";
import { ROUTES } from "./constants.js";
import { DataDocProvider, useDataDoc } from "./context/DataDocContext.jsx";
import { ErrorBanner } from "./components/common/ErrorBanner.jsx";
import { ErrorBoundary } from "./components/common/ErrorBoundary.jsx";
import { PageMessage } from "./components/common/PageMessage.jsx";
import { DataPage } from "./components/data/DataPage.jsx";
import { HomePage } from "./components/home/HomePage.jsx";
import { InsightsPage } from "./components/insights/InsightsPage.jsx";
import { FileDrop } from "./components/layout/FileDrop.jsx";
import { Footer } from "./components/layout/Footer.jsx";
import { ReadingStrip } from "./components/layout/ReadingStrip.jsx";
import { TopBar } from "./components/layout/TopBar.jsx";
import { ProblemsPage } from "./components/problems/ProblemsPage.jsx";
import { QueryPage } from "./components/query/QueryPage.jsx";
import { RequireData } from "./components/routing/RequireData.jsx";

const HOME_TITLE = document.title; // From index.html.
const TITLES = {
  [ROUTES.EXPLORE]: "Problems",
  [ROUTES.DATA]: "Data",
  [ROUTES.QUERY]: "Ask",
  [ROUTES.INSIGHTS]: "Summary",
};

function NotFound() {
  return (
    <PageMessage
      text="404"
      title="There is no page here"
      actions={<Link className="btn" to={ROUTES.UPLOAD}>Go to the first page</Link>}
    >
      <p>The address may have a typo in it.</p>
    </PageMessage>
  );
}

const withData = (page) => <RequireData>{page}</RequireData>;

export function AppShell() {
  const { setError, error, failedSql, fileName } = useDataDoc();
  const { pathname } = useLocation();

  // A layout effect, so it runs before a page scrolls to its own content.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  // The button that led here is gone, so the keyboard and the screen reader go to the new page's title.
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    const main = document.getElementById("content");
    if (document.activeElement?.closest(".tabs") || main.contains(document.activeElement)) return;
    const title = main.querySelector("h1") ?? main;
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }, [pathname]);

  useEffect(() => {
    const page = TITLES[pathname];
    document.title = page && fileName ? `${page} in ${fileName} | DataDoc AI` : HOME_TITLE;
  }, [pathname, fileName]);

  return (
    <div className="app">
      <a className="skip" href="#content">Skip to the page</a>
      <TopBar />
      <FileDrop />
      <ReadingStrip />
      {/* The Ask page shows SQL errors beside the box, with a way to fix them. */}
      <ErrorBanner message={failedSql && (failedSql.byAi || pathname === ROUTES.QUERY) ? "" : error} onDismiss={() => setError("")} />

      <main id="content" tabIndex={-1}>
        <ErrorBoundary key={pathname}>
          <Routes>
            <Route path={ROUTES.UPLOAD} element={<HomePage />} />
            <Route path={ROUTES.EXPLORE} element={withData(<ProblemsPage />)} />
            <Route path={ROUTES.DATA} element={withData(<DataPage />)} />
            <Route path={ROUTES.QUERY} element={withData(<QueryPage />)} />
            <Route path={ROUTES.INSIGHTS} element={withData(<InsightsPage />)} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </ErrorBoundary>
      </main>

      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <DataDocProvider>
        <AppShell />
      </DataDocProvider>
    </BrowserRouter>
  );
}
