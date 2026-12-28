export const metadata = { title: "Privacy — BrainBox" };

const PARTS = [
  [
    "Without an account",
    "You can play everything signed out. Your games then stay in this browser and are not sent to us.",
  ],
  [
    "With an account",
    "We store your name, your email address, your password in hashed form, and the games you finish. For each sign-in we also store the IP address and the browser, to keep the account secure. A cookie keeps you signed in.",
  ],
  [
    "Rooms",
    "A room holds the name you typed, the moves and the chat. It is deleted two hours after the last thing that happens in it.",
  ],
  [
    "Services we use",
    "Resend delivers our emails, such as password resets. Traffic to this site passes through Cloudflare, which also checks the sign-up and password-reset forms for bots (Turnstile). Errors in the app are reported to our own server. We do not sell your data.",
  ],
  [
    "Analytics",
    "If you accept, Google Analytics counts page views. It sets cookies (_ga and _ga_*) and receives your IP address, browser details and the pages you visit, without room codes or names. Google processes this under its own privacy policy. Nothing loads if you decline or have not chosen. The switch at the foot of every page changes your choice at any time, and turning it off removes the cookies.",
  ],
];

export default function PrivacyPage() {
  return (
    <div className="board__inner play__head" style={{ display: "block", paddingBottom: 80 }}>
      <h1 className="play__title">Privacy</h1>
      {PARTS.map(([title, text]) => (
        <section key={title} style={{ marginTop: 32 }}>
          <h2 className="zone-label">{title}</h2>
          <p className="note" style={{ marginTop: 10 }}>
            {text}
          </p>
        </section>
      ))}
    </div>
  );
}
