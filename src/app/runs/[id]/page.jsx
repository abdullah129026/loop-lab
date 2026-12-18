import RunDetailPage from "./run-detail";

// Per-request page: the run id comes from the URL and the data from
// the API, so there is no static shell to prerender.
export const instant = false;

export default function Page({ params }) {
  return <RunDetailPage params={params} />;
}
