"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { createWeddingSchema, DEFAULT_TIMEZONE, weddingTimezones, type CreateWeddingInput } from "../schemas";
import { DraftNotice, WeddingIcon } from "./wedding-ui";
import styles from "./onboarding.module.css";

type Reply = { data?: { id?: string }; error?: { code?: string; message?: string; fieldErrors?: Record<string, string[]> } };

export function CreateWeddingForm() {
  const router = useRouter();
  const [partnerOne, setPartnerOne] = useState(""), [partnerTwo, setPartnerTwo] = useState("");
  const [city, setCity] = useState(""), [date, setDate] = useState(""), [undecided, setUndecided] = useState(false);
  const [timezone, setTimezone] = useState(DEFAULT_TIMEZONE);
  const [pending, setPending] = useState(false), [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState(""), [fields, setFields] = useState<Record<string, string[]>>({});
  const dateInput = useRef<HTMLInputElement>(null);
  const previousDate = useRef("");
  const submitting = useRef(false);
  const attempt = useRef<{ key: string; input: CreateWeddingInput } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setError(""); setFields({});
    if (!undecided && dateInput.current?.validity.badInput) {
      setFields({ weddingDate: ["Enter a complete calendar date, or leave it blank."] });
      dateInput.current.focus();
      return;
    }
    const parsed = createWeddingSchema.safeParse({ couple: { partnerOneName: partnerOne, partnerTwoName: partnerTwo }, city: city.trim() || null, weddingDate: undecided ? null : dateInput.current?.value || null, timezone });
    if (!parsed.success) {
      const errors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) (errors[issue.path.join(".") || "_form"] ??= []).push(issue.message);
      setFields(errors);
      return;
    }
    const recovering = Boolean(attempt.current);
    const request = attempt.current ?? { key: crypto.randomUUID(), input: parsed.data };
    attempt.current = request;
    submitting.current = true; setPending(true);
    try {
      const response = await fetch("/api/weddings", { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json", "Idempotency-Key": request.key }, body: JSON.stringify(request.input), signal: AbortSignal.timeout(20000) });
      const reply: Reply = await response.json();
      if (response.ok && reply.data?.id && /^[a-f0-9]{24}$/.test(reply.data.id)) {
        router.replace(`/weddings/${reply.data.id}/created`); router.refresh();
        return;
      }
      if (!recovering && [401, 403, 422, 429].includes(response.status)) {
        attempt.current = null; setUncertain(false);
        setFields(reply.error?.fieldErrors || {});
        setError(reply.error?.message || "Please check your details and try again.");
      } else {
        setUncertain(true);
        setError(reply.error?.message || "We couldn’t confirm whether your wedding was created.");
      }
    } catch {
      setUncertain(true);
      setError("We couldn’t confirm whether your wedding was created. Your details are still here.");
    } finally { submitting.current = false; setPending(false); }
  }

  const fieldError = (name: string) => fields[name] && <p className={styles.fieldError} id={`${name}-error`} role="alert">{fields[name].join(" ")}</p>;
  return <form onSubmit={submit} noValidate aria-busy={pending} className={styles.form}>
    {(error || uncertain) && <div role="alert" className={styles.errorBanner}><p>{error}</p>{uncertain && <p>Check <Link href="/weddings">Your weddings</Link> before trying again. Your details are locked to this request so checking it again won’t create a second wedding.</p>}{!uncertain && <p>Your entries have been kept. <Link href="/login">Sign in again</Link> if your session has ended.</p>}</div>}
    {fields._form && <p className={styles.fieldError} role="alert">{fields._form.join(" ")}</p>}
    <fieldset disabled={pending || uncertain} className={styles.formFields}>
      <legend className={styles.srOnly}>Wedding details</legend>
      <div className={styles.nameFields}>
        <div className={styles.field}><label htmlFor="partner-one">Partner one’s name <span>Optional</span></label><input id="partner-one" name="couple.partnerOneName" autoComplete="off" placeholder="e.g. Aanya" maxLength={120} value={partnerOne} onChange={(e) => setPartnerOne(e.target.value)} aria-invalid={Boolean(fields["couple.partnerOneName"])} aria-describedby={fields["couple.partnerOneName"] ? "couple.partnerOneName-error" : undefined} />{fieldError("couple.partnerOneName")}</div>
        <div className={styles.field}><label htmlFor="partner-two">Partner two’s name <span>Optional</span></label><input id="partner-two" name="couple.partnerTwoName" autoComplete="off" placeholder="e.g. Arjun" maxLength={120} value={partnerTwo} onChange={(e) => setPartnerTwo(e.target.value)} aria-invalid={Boolean(fields["couple.partnerTwoName"])} aria-describedby={fields["couple.partnerTwoName"] ? "couple.partnerTwoName-error" : undefined} />{fieldError("couple.partnerTwoName")}</div>
      </div>
      <div className={styles.field}><label htmlFor="wedding-city">Wedding city <span>Optional</span></label><input id="wedding-city" name="city" autoComplete="off" placeholder="e.g. Udaipur, Rajasthan" maxLength={120} value={city} onChange={(e) => setCity(e.target.value)} aria-invalid={Boolean(fields.city)} aria-describedby={fields.city ? "city-error" : undefined} />{fieldError("city")}</div>
      <div className={styles.datePanel}>
        <div className={styles.field}><label htmlFor="wedding-date">Wedding date <span>Optional</span></label><input ref={dateInput} id="wedding-date" name="weddingDate" type="date" value={date} disabled={undecided} onInput={(e) => setDate(e.currentTarget.value)} onChange={(e) => setDate(e.target.value)} aria-invalid={Boolean(fields.weddingDate)} aria-describedby={`date-hint${fields.weddingDate ? " weddingDate-error" : ""}`} />{fieldError("weddingDate")}</div>
        <label className={styles.checkbox}><input type="checkbox" checked={undecided} onChange={(e) => { setUndecided(e.target.checked); if (e.target.checked) { previousDate.current = dateInput.current?.value || date; setDate(""); } else setDate(previousDate.current); }} />Not decided yet</label>
        <p className={styles.helper} id="date-hint">Individual functions can have their own dates and venues later.</p>
      </div>
      <div className={styles.field}><label htmlFor="wedding-timezone">Time zone</label><select id="wedding-timezone" name="timezone" value={timezone} onChange={(e) => setTimezone(e.target.value)} aria-describedby="timezone-hint">{weddingTimezones.map(([value, label]) => <option key={value} value={value}>{label} — {value}</option>)}</select><p id="timezone-hint" className={styles.helper}>Function times will be shown in this time zone.</p>{fieldError("timezone")}</div>
    </fieldset>
    <DraftNotice />
    <div className={styles.formActions}><button className="button" type="submit" disabled={pending}>{pending ? "Creating your draft…" : uncertain ? "Check this request again" : "Create wedding"}<WeddingIcon kind="arrow" /></button><Link className="text-link" href="/weddings">Back to your weddings</Link></div>
  </form>;
}
