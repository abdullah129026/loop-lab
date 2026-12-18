import RevisionDetailPage from "./revision-detail";

// Per-request page: the version comes from the URL.
export const instant = false;

export default function Page({ params }) {
  return <RevisionDetailPage params={params} />;
}
