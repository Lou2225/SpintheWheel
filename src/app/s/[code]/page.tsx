import { LandingHero } from "@/features/entry/landing-hero";

interface InviteSpinPageProps {
  params: Promise<{ code: string }>;
}

export default async function InviteSpinPage({ params }: InviteSpinPageProps) {
  const { code } = await params;
  return <LandingHero inviteCode={code.toUpperCase()} />;
}
