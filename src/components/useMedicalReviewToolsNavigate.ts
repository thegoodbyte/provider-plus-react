import { useLocation, useNavigate } from "react-router-dom";
/** Keep explicitly opened advanced tools in that view while moving between MRRs. */
export default function useMedicalReviewToolsNavigate() {
  const navigate = useNavigate(),
    location = useLocation();
  return (to: any, options?: any) => {
    if (new URLSearchParams(location.search).get("view") !== "tools")
      return navigate(to, options);
    if (
      typeof to === "string" &&
      /^\/(admin\/medical-review-requests|medical\/review-requests|medical-review-requests)(\/|\?|$)/.test(
        to,
      )
    ) {
      const url = new URL(to, window.location.origin);
      url.searchParams.set("view", "tools");
      return navigate(url.pathname + url.search + url.hash, options);
    }
    return navigate(to, options);
  };
}
