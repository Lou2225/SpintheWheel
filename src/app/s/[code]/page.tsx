import { LandingHero } from "@/features/entry/landing-hero";

interface InviteSpinPageProps {
  params: Promise<{ code: string }>;
}

export default async function InviteSpinPage({ params }: InviteSpinPageProps) {
  const { code } = await params;
  const decoded = decodeURIComponent(code).trim().toUpperCase();
  return <LandingHero inviteCode={decoded} />;
}
