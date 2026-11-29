import Link from "next/link";

import { BrandLogo, BrandMark } from "@/components/layout/brand-logo";
import { SiteHeader } from "@/components/layout/site-header";

import { Icon, type IconName } from "./icon";
import styles from "./home-page.module.css";

const steps: { icon: IconName; title: string; description: string; note: string }[] = [
  { icon: "calendar", title: "Create your wedding", description: "Start with your names, your city, and a date. The rest can come together as you go.", note: "A little space to begin" },
  { icon: "people", title: "Bring family together", description: "Invite your partner and trusted family to one shared space, with clear Admin and Organiser roles.", note: "Both families. One team." },
  { icon: "checklist", title: "Plan every function", description: "Bring the schedule, responsibilities, vendors, and household invitations into the same plan.", note: "Every detail, connected" },
];

const faqs = [
  { question: "Can I start planning here today?", answer: "ShaadiSorted is currently in development. You can create an account, start a draft wedding, and edit its details. Team invitations are available when email is configured. The illustrations show planned tools such as functions and tasks." },
  { question: "Will ShaadiSorted be free to use?", answer: "Yes. ShaadiSorted is being built as a free wedding planner, with no subscriptions or paid feature tiers." },
  { question: "Can both families help with the planning?", answer: "Yes. Each wedding will have one shared workspace. Admins can invite planning members by email as Admins or Organisers. Both roles can manage functions, tasks, vendors, and households; team access and wedding deletion are reserved for Admins." },
  { question: "Can a household attend different functions?", answer: "Yes. Each household will be invited to specific functions and respond separately to each one. An attending response includes the representative plus their accompanying attendees; unanswered or declined responses contribute zero confirmed attendees." },
  { question: "Will guests need an app or account?", answer: "No. A household link will open its invited functions and RSVP controls in a browser. A separate shared gallery link or venue QR will allow photo viewing and uploads, without giving access to household responses or planning information." },
  { question: "Who will be able to see our wedding information?", answer: "Planning information will be available to the wedding’s current team members. A valid household link will grant only that household’s guest access, plus the shared gallery. Anyone holding a guest link can use its permitted features, so links should be shared carefully and can be revoked." },
];

function CheckList({ items }: { items: string[] }) {
  return <ul className={styles.checkList}>{items.map((item) => <li key={item}><Icon name="check" /><span>{item}</span></li>)}</ul>;
}

function PlannerIllustration() {
  return (
    <figure className={styles.planner} aria-label="Illustration of the planned wedding workspace">
      <div className={styles.plannerHeading}>
        <BrandMark className={styles.monogram} />
        <div><span className={styles.smallLabel}>Your wedding, together</span><p>One shared plan.</p></div>
        <Icon name="flower" className={styles.plannerFlower} />
      </div>
      <div className={styles.functionNames} aria-label="Example function names">
        <span>Mehendi</span><span>Haldi</span><span className={styles.highlightedFunction}>Sangeet</span><span>Ceremony</span><span>Reception</span>
      </div>
      <div className={styles.functionCard}>
        <div className={styles.cardEyebrow}><Icon name="calendar" /><span>Every function has its place</span></div>
        <h2>From the first mehendi<br />to the last dance.</h2>
        <p>A date, a place, and all the details<br className={styles.desktopBreak} /> that make it yours.</p>
        <div className={styles.functionDetails}><span><Icon name="calendar" /> Schedule</span><span><Icon name="pin" /> Venue</span><span><Icon name="heart" /> Little details</span></div>
      </div>
      <div className={styles.plannerBottom}>
        <div><Icon name="checklist" /><span>A clear next step</span><small>Tasks & responsibilities</small></div>
        <div><Icon name="people" /><span>Your people, included</span><small>Households & invitations</small></div>
      </div>
      <figcaption>Planner illustration <span aria-hidden="true">·</span> Features in development</figcaption>
    </figure>
  );
}

export function HomePage({ signedInName, accountUnavailable = false }: { signedInName?: string; accountUnavailable?: boolean }) {
  return (
    <>
      <SiteHeader area="Welcome" homeNavigation signedInName={signedInName} accountUnavailable={accountUnavailable} />
      <main id="main-content" className={styles.main}>
        <section className={styles.hero} aria-labelledby="page-title">
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}><span className={styles.dot} /> Made for Indian weddings</p>
            <h1 id="page-title">Every celebration.<br /><em>Beautifully sorted.</em></h1>
            <p className={styles.heroDescription}>Bring your functions, family, tasks, vendors, and guests together in one shared wedding plan.</p>
            <div className={styles.actions}><Link className="button" href={signedInName ? "/weddings" : "/register"}>{signedInName ? "Your weddings" : "Start planning"} <Icon name="arrow" /></Link><a className={styles.secondaryButton} href="#features">Explore the planner <Icon name="down" /></a></div>
            <p className={styles.availability}><span className={styles.dot} /> In development. Create your account; wedding tools come next.</p>
            <div className={styles.heroNote}><span className={styles.iconWell}><Icon name="people" /></span><div><strong>Many functions. Both families. One plan.</strong><p>A little less coordination. A little more celebration.</p></div></div>
          </div>
          <PlannerIllustration />
        </section>

        <section id="how-it-works" className={styles.section} aria-labelledby="how-title">
          <div className={styles.sectionHeading}><p className={styles.eyebrow}>Simple, shared coordination</p><h2 id="how-title">A thoughtful beginning.<br /><em>A calmer way to plan.</em></h2><p>Built around the people and celebrations that matter to you.</p></div>
          <ol className={styles.steps}>
            {steps.map((step, index) => <li key={step.title}><div className={styles.stepTop}><Icon name={step.icon} /><span>0{index + 1}</span></div><h3>{step.title}</h3><p>{step.description}</p><span className={styles.stepNote}>{step.note}</span></li>)}
          </ol>
          <p className={styles.inviteNote}><Icon name="link" /><span>A space of your own, or a place in the family plan. Joining a team will use an invitation sent to your email.</span></p>
        </section>

        <section id="features" className={styles.features} aria-label="Planned wedding planning features">
          <div className={styles.featureRow}>
            <div className={styles.featureCopy}><p className={styles.eyebrow}>Every celebration, considered</p><h2>One wedding.<br /><em>So many moments.</em></h2><p>A mehendi in the garden. A sangeet across town. Keep each function’s schedule, venue, and guest details in one place.</p><CheckList items={["Custom functions across dates and venues", "Dress codes, directions, and guest instructions", "One chronological schedule in your wedding’s timezone"]} /></div>
            <figure className={styles.scheduleIllustration}>
              <figcaption><Icon name="calendar" /><span>Your celebrations</span><small>Function illustration</small></figcaption>
              <div className={styles.eventLine}><span className={styles.eventMarker} /><div><span className={styles.smallLabel}>The beginning</span><h3>Mehendi</h3><p>Colour, laughter, and a little anticipation.</p><span className={styles.eventMeta}>Date & time <span>·</span> Venue & directions</span></div><Icon name="flower" /></div>
              <div className={styles.eventLine}><span className={styles.eventMarker} /><div><span className={styles.smallLabel}>The celebration</span><h3>Sangeet</h3><p>A night for your favourite people.</p><span className={styles.eventMeta}>Dress code <span>·</span> Guest instructions</span></div><Icon name="flower" /></div>
              <div className={styles.eventLine}><span className={styles.eventMarker} /><div><span className={styles.smallLabel}>The big day</span><h3>Wedding ceremony</h3><p>The moment it all comes together.</p><span className={styles.eventMeta}>Invited households <span>·</span> RSVPs</span></div><Icon name="heart" /></div>
            </figure>
          </div>

          <div className={`${styles.featureRow} ${styles.reverseRow}`}>
            <figure className={styles.taskIllustration}>
              <figcaption><Icon name="checklist" /><span>A little clarity for everyone</span></figcaption>
              <div className={styles.taskRows}>{["Choose the invitations", "Meet the photographer", "Plan the sangeet music"].map((task) => <div key={task}><span className={styles.emptyCheck} /><span>{task}</span><Icon name="arrow" /></div>)}</div>
              <div className={styles.taskFields}><span>One assignee</span><span>A due date</span><span>A clear status</span></div>
              <p className={styles.illustrationNote}>Illustrative task ideas. Your plan starts with you.</p>
            </figure>
            <div className={styles.featureCopy}><p className={styles.eyebrow}>Shared responsibility</p><h2>A clear next step.<br /><em>For every helping hand.</em></h2><p>Give each task a person, a priority, and a due date. Both families work from the same plan, with room for everyone to lend a hand.</p><CheckList items={["Wedding-wide tasks or a task for one function", "To do, in progress, and completed", "In-app notifications for assignments and due-date changes"]} /></div>
          </div>

          <div className={styles.detailsStrip}>
            <div><Icon name="link" /><h3>Your vendors, together.</h3><p>Contacts, notes, status, and function associations in a single place.</p></div>
            <div><span className={styles.rupee} aria-hidden="true">₹</span><h3>A little perspective.</h3><p>One optional overall estimate in INR, to keep the bigger picture in view.</p></div>
            <div><Icon name="people" /><h3>Every invitation matters.</h3><p>Manage households and understand attendance separately for each function.</p></div>
          </div>
        </section>

        <section id="for-your-guests" className={styles.guestSection} aria-labelledby="guest-title">
          <div className={styles.guestCopy}><p className={styles.eyebrow}>For the people celebrating with you</p><h2 id="guest-title">A warm welcome.<br /><em>Without the extra steps.</em></h2><p>A household link will bring guests to their invited functions and RSVP controls, right in their browser.</p><CheckList items={["A separate response for each invited function", "Shared photos through household links or a gallery-only QR", "External stream access for the relevant invited function", "No guest accounts or app downloads"]} /><p className={styles.guestFootnote}>The gallery is shared. Household responses stay household-specific.</p></div>
          <figure className={styles.phone}>
            <div className={styles.phoneTop}><span /><span /></div>
            <figcaption>Guest experience illustration</figcaption>
            <BrandMark className={styles.phoneMonogram} />
            <span className={styles.smallLabel}>Together is a lovely place to be</span>
            <h3>You’re invited.</h3><p>The moments.<br />The people. The memories.</p>
            <div className={styles.phoneFunctions}><span>Your invited functions</span>{["Mehendi", "Sangeet", "Reception"].map((name) => <div key={name}><span>{name}</span><Icon name="arrow" /></div>)}</div>
            <div className={styles.phoneGallery}><Icon name="camera" /><div><strong>A shared gallery</strong><span>Every perspective. One celebration.</span></div></div>
            <span className={styles.phoneEnd}>Made for celebrating, together.</span>
          </figure>
        </section>

        <section id="faqs" className={`${styles.section} ${styles.faqSection}`} aria-labelledby="faq-title">
          <div className={styles.sectionHeading}><p className={styles.eyebrow}>A little clarity</p><h2 id="faq-title">Before the celebrations.</h2><p>A few things you might be wondering.</p></div>
          <div className={styles.faqs}>{faqs.map((faq) => <details key={faq.question}><summary>{faq.question}<span aria-hidden="true" className={styles.faqPlus} /></summary><p>{faq.answer}</p></details>)}</div>
        </section>

        <section className={styles.closing} aria-labelledby="closing-title"><BrandMark className={styles.closingMonogram} /><p className={styles.eyebrow}>For the big day. And every little detail.</p><h2 id="closing-title">Make room<br className={styles.mobileBreak} /> for the <em>celebration.</em></h2><p>A shared plan for everything ahead.<br />More time for the moments you’ll remember.</p><Link className="button" href={signedInName ? "/weddings" : "/register"}>{signedInName ? "Your weddings" : "Start planning"} <Icon name="arrow" /></Link><span className={styles.closingAvailability}>Create an account · Wedding tools coming next</span></section>
      </main>
      <footer className={styles.footer}><div><Link className={styles.footerBrand} href="/" aria-label="ShaadiSorted home"><BrandLogo /></Link><p>A calm, shared space to plan Indian weddings together.</p></div><nav aria-label="Footer navigation"><a href="#how-it-works">How it works</a><a href="#faqs">Questions?</a><Link href={signedInName ? "/weddings" : "/login"}>{signedInName ? "Your weddings" : "Sign in"} <Icon name="arrow" /></Link></nav><div className={styles.footerBottom}><span>© {new Date().getUTCFullYear()} ShaadiSorted</span><span>Thoughtfully taking shape. Currently in development.</span><span>Made for togetherness.</span></div></footer>
    </>
  );
}
