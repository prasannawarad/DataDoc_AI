import { useLayoutEffect } from "react";
import { BrowserRouter, Routes, Route, Link, useLocation } from "react-router-dom";
import { DataDocProvider, useDataDoc } from "./context/DataDocContext.jsx";
import { ROUTES } from "./constants.js";
import { Navbar } from "./components/layout/Navbar.jsx";
import { Footer } from "./components/layout/Footer.jsx";
import { ErrorBanner } from "./components/common/ErrorBanner.jsx";
import { ErrorBoundary } from "./components/common/ErrorBoundary.jsx";
import { RequireData } from "./components/routing/RequireData.jsx";
import { UploadPage } from "./components/upload/UploadPage.jsx";
import { ExplorePage } from "./components/explore/ExplorePage.jsx";
import { QueryPage } from "./components/query/QueryPage.jsx";
import { InsightsPage } from "./components/insights/InsightsPage.jsx";

function NotFound() {
  return (
    <div className="dd-card">
      <h1 className="dd-page-title">There is no page here</h1>
      <p className="dd-page-desc">
        <Link to={ROUTES.UPLOAD}>Go to the first page</Link>
      </p>
    </div>
  );
}

export function AppShell() {
  const { setError, error } = useDataDoc();
  const { pathname } = useLocation();

  // A layout effect, so it runs before a page scrolls to its own content.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="dd-wrapper">
      <Navbar />

      <main className="dd-main">
        <ErrorBanner message={error} onDismiss={() => setError("")} />

        <ErrorBoundary key={pathname}>
          <Routes>
            <Route path={ROUTES.UPLOAD} element={<UploadPage />} />
            <Route
              path={ROUTES.EXPLORE}
              element={
                <RequireData>
                  <ExplorePage />
                </RequireData>
              }
            />
            <Route
              path={ROUTES.QUERY}
              element={
                <RequireData>
                  <QueryPage />
                </RequireData>
              }
            />
            <Route
              path={ROUTES.INSIGHTS}
              element={
                <RequireData>
                  <InsightsPage />
                </RequireData>
              }
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </ErrorBoundary>

        <Footer />
      </main>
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
