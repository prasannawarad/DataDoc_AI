import { BrowserRouter, Routes, Route } from "react-router-dom";
import { DataDocProvider, useDataDoc } from "./context/DataDocContext.jsx";
import { ROUTES } from "./constants.js";
import { Navbar } from "./components/layout/Navbar.jsx";
import { Footer } from "./components/layout/Footer.jsx";
import { ErrorBanner } from "./components/common/ErrorBanner.jsx";
import { RequireData } from "./components/routing/RequireData.jsx";
import { UploadPage } from "./components/upload/UploadPage.jsx";
import { ExplorePage } from "./components/explore/ExplorePage.jsx";
import { QueryPage } from "./components/query/QueryPage.jsx";
import { InsightsPage } from "./components/insights/InsightsPage.jsx";

function AppShell() {
  const {
    setError,
    error,
  } = useDataDoc();

  return (
    <div className="dd-wrapper">
      <Navbar />

      <div className="dd-main">
        <ErrorBanner message={error} onDismiss={() => setError("")} />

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
        </Routes>

        <Footer />
      </div>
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
