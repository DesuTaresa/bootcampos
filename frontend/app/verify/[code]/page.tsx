import { CertificateVerifierClient } from "@/components/verify/CertificateVerifierClient";

export default function VerifyCertificateByCodePage({
  params,
}: {
  params: { code: string };
}) {
  return (
    <CertificateVerifierClient
      initialCode={decodeURIComponent(params.code || "")}
    />
  );
}
