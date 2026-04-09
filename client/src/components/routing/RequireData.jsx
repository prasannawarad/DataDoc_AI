import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useDataDoc } from "../../context/DataDocContext.jsx";
import { ROUTES } from "../../constants.js";

export function RequireData({ children }) {
  const { csvData } = useDataDoc();
  const navigate = useNavigate();

  useEffect(() => {
    if (!csvData) {
      navigate(ROUTES.UPLOAD, { replace: true });
    }
  }, [csvData, navigate]);

  if (!csvData) return null;
  return children;
}
