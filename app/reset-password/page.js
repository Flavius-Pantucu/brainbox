import { ResetForm } from "../../components/board/reset-form";

export const metadata = {
  title: "Choose a new password — BrainBox",
  // the address carries the token; keep it out of every Referer
  referrer: "no-referrer",
};

export default async function ResetPasswordPage({ searchParams }) {
  const { token } = await searchParams;
  return <ResetForm token={typeof token === "string" ? token : null} />;
}
