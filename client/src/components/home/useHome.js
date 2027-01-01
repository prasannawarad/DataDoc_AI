import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import { ROUTES } from "../../constants.js";
import { useDataDoc } from "../../context/DataDocContext.jsx";

/** Opens the sample in the app. Give it a problem to open there, or another page to start on. */
export function useOpenSample() {
  const { loadSample, setOpenIssueId } = useDataDoc();
  const navigate = useNavigate();
  return ({ problem, page = ROUTES.EXPLORE } = {}) => {
    loadSample();
    if (problem) setOpenIssueId(problem);
    navigate(page);
  };
}

/** [ref, seen]: true once the element has been on screen, for marks that draw themselves there. Always true in print. */
export function useSeen() {
  const ref = useRef(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (seen) return undefined;
    const show = () => setSeen(true);
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && show(), { threshold: 0.25 });
    observer.observe(ref.current);
    window.addEventListener("beforeprint", show);
    return () => {
      observer.disconnect();
      window.removeEventListener("beforeprint", show);
    };
  }, [seen]);
  return [ref, seen];
}

const phone = typeof matchMedia === "undefined" ? null : matchMedia("(max-width: 760px)");
const onPhoneChange = (listener) => {
  phone?.addEventListener("change", listener);
  return () => phone?.removeEventListener("change", listener);
};
/** The sheet puts its notes under the rows on a phone, so the table itself differs. The width is the one in home.css. */
export const useIsPhone = () => useSyncExternalStore(onPhoneChange, () => Boolean(phone?.matches));
