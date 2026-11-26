"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type ReactNode } from "react";

import { weddingSettingsSchema, weddingTimezones, weddingTitle, type WeddingDTO } from "../schemas";
import { formatBudgetInput, parseBudgetPaise } from "./budget-input";
import { WeddingIcon } from "./wedding-ui";
import common from "./onboarding.module.css";
import styles from "./wedding-settings.module.css";

type FieldErrors = Record<string, string[]>;
type Reply = { data?: WeddingDTO; error?: { code: string; message: string; fieldErrors?: FieldErrors } };
type Feedback = { kind: "saved" | "error" | "conflict"; message: string };

function savedFields(wedding: WeddingDTO) {
  return {
    "couple.partnerOneName": wedding.couple.partnerOneName ?? "",
    "couple.partnerTwoName": wedding.couple.partnerTwoName ?? "",
    city: wedding.city ?? "",
    weddingDate: wedding.weddingDate ?? "",
    timezone: wedding.timezone,
    introduction: wedding.introduction,
    overallBudgetPaise: formatBudgetInput(wedding.overallBudgetPaise),
  };
}

function Field({ id, label, optional = true, hint, errors, children }: {
  id: string;
  label: string;
  optional?: boolean;
  hint?: ReactNode;
  errors?: string[];
  children: (accessibility: { "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode;
}) {
  const description = [hint && `${id}-hint`, errors?.length && `${id}-error`].filter(Boolean).join(" ");
  return <div className={common.field}>
    <label htmlFor={id}>{label}{optional && <span>Optional</span>}</label>
    {hint && <p id={`${id}-hint`} className={common.helper}>{hint}</p>}
    {children({ "aria-invalid": errors?.length ? true : undefined, "aria-describedby": description || undefined })}
    {errors?.length ? <p className={common.fieldError} id={`${id}-error`}>{errors.join(" ")}</p> : null}
  </div>;
}

export function WeddingSettingsForm({ initialWedding }: { initialWedding: WeddingDTO }) {
  const router = useRouter();
  const [wedding, setWedding] = useState(initialWedding);
  const [values, setValues] = useState(() => savedFields(initialWedding));
  const [undecided, setUndecided] = useState(false);
  const [partialDate, setPartialDate] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [pending, setPending] = useState<"save" | "load" | null>(null);
  const busy = useRef(false);
  const dateInput = useRef<HTMLInputElement>(null);
  const previousDate = useRef("");
  const dashboard = `/weddings/${wedding.id}/dashboard`;
  const endpoint = `/api/weddings/${wedding.id}`;
  const changed = partialDate || JSON.stringify(values) !== JSON.stringify(savedFields(wedding));
  const conflicting = feedback?.kind === "conflict";

  function edit(field: keyof typeof values, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: [] }));
    if (feedback?.kind === "saved") setFeedback(null);
  }

  function acceptSaved(next: WeddingDTO) {
    setWedding(next);
    setValues(savedFields(next));
    setUndecided(false);
    setPartialDate(false);
    previousDate.current = "";
    if (dateInput.current) dateInput.current.value = next.weddingDate ?? "";
    setErrors({});
    router.refresh();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || conflicting) return;
    const form = event.currentTarget;
    const fieldErrors: FieldErrors = {};
    const date = dateInput.current;
    if (!undecided && date?.validity.badInput) {
      fieldErrors.weddingDate = ["Enter a complete calendar date, or leave it blank."];
    }
    const budget = parseBudgetPaise(values.overallBudgetPaise);
    if (budget === undefined) {
      fieldErrors.overallBudgetPaise = ["Enter a non-negative INR amount with up to two decimal places, or leave it blank."];
    }
    const parsed = weddingSettingsSchema.safeParse({
      expectedVersion: wedding.version,
      couple: { partnerOneName: values["couple.partnerOneName"], partnerTwoName: values["couple.partnerTwoName"] },
      city: values.city,
      weddingDate: undecided ? null : date?.value || null,
      timezone: values.timezone,
      introduction: values.introduction,
      overallBudgetPaise: budget,
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) (fieldErrors[issue.path.join(".") || "_form"] ??= []).push(issue.message);
    }
    setErrors(fieldErrors);
    if (!parsed.success || Object.keys(fieldErrors).length) {
      setFeedback({ kind: "error", message: "Review the highlighted fields before saving." });
      const firstError = Object.keys(fieldErrors)[0];
      if (firstError) form.ownerDocument.getElementById(firstError)?.focus();
      return;
    }
    const saved = savedFields(wedding);
    if (!changed && (date?.value || "") === saved.weddingDate) return;
    busy.current = true;
    setPending("save");
    setFeedback(null);
    try {
      const response = await fetch(endpoint, {
        method: "PATCH", cache: "no-store", credentials: "same-origin",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(parsed.data),
        signal: AbortSignal.timeout(20000),
      });
      const reply: Reply = await response.json();
      if (response.ok && reply.data?.id === wedding.id) {
        acceptSaved(reply.data);
        setFeedback({ kind: "saved", message: "Wedding details saved." });
      } else if (response.status === 409 && reply.error?.code === "VERSION_CONFLICT") {
        setFeedback({ kind: "conflict", message: "These details changed since you opened them. Review the latest version before saving again." });
      } else {
        setErrors(reply.error?.fieldErrors ?? {});
        setFeedback({ kind: "error", message: response.status >= 500
          ? "We couldn’t confirm whether your changes were saved. Your edits are still here. Please try again."
          : reply.error?.message || "We couldn’t save your changes. Please try again." });
      }
    } catch {
      setFeedback({ kind: "error", message: "We couldn’t confirm whether your changes were saved. Your edits are still here. Please try again." });
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  async function loadLatest() {
    if (busy.current) return;
    busy.current = true;
    setPending("load");
    try {
      const response = await fetch(endpoint, { credentials: "same-origin", cache: "no-store", signal: AbortSignal.timeout(20000) });
      const reply: Reply = await response.json();
      if (!response.ok || reply.data?.id !== wedding.id) {
        setFeedback({ kind: "conflict", message: reply.error?.message || "We couldn’t load the latest details. Your edits are still here." });
        return;
      }
      acceptSaved(reply.data);
      setFeedback({ kind: "saved", message: "Latest wedding details loaded." });
    } catch {
      setFeedback({ kind: "conflict", message: "We couldn’t load the latest details. Your edits are still here." });
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  function textField(id: "couple.partnerOneName" | "couple.partnerTwoName" | "city", label: string) {
    return <Field id={id} label={label} errors={errors[id]}>{(a11y) =>
      <input id={id} maxLength={120} value={values[id]} onChange={(event) => edit(id, event.target.value)} {...a11y} />
    }</Field>;
  }

  return <section className={common.formPage}>
    <Link className="text-link" href={dashboard}>← Back to dashboard</Link>
    <div className={styles.heading}>
      <div className={styles.identity}>
        <p>{weddingTitle(wedding.couple)}</p>
        <span className={common.lifecycle}>{wedding.status === "DRAFT" ? "Draft" : "Active"}</span>
      </div>
      <h1>Wedding details</h1>
      <p className={common.lead}>Complete your details now, or update them as your plans take shape.</p>
    </div>
    {feedback && <div role={feedback.kind === "saved" ? "status" : "alert"} className={
      feedback.kind === "error" ? common.errorBanner : feedback.kind === "conflict" ? styles.conflict : styles.success
    }>
      <p>{feedback.message}</p>
      {conflicting && <>
        <p>Loading the latest details replaces your unsaved edits. You can copy your entries before loading.</p>
        <button className="button" type="button" disabled={Boolean(pending)} onClick={loadLatest}>
          {pending === "load" ? "Loading…" : "Load latest details"}
        </button>
      </>}
    </div>}
    <form noValidate aria-busy={Boolean(pending)} className={common.formCard} onSubmit={submit}>
      <fieldset disabled={Boolean(pending)} className={common.formFields}>
        <legend className={common.srOnly}>Wedding details</legend>
        <section className={styles.section} aria-labelledby="couple-heading">
          <h2 id="couple-heading">Couple</h2>
          <div className={common.nameFields}>
            {textField("couple.partnerOneName", "Partner one’s name")}
            {textField("couple.partnerTwoName", "Partner two’s name")}
          </div>
        </section>
        <section className={styles.section} aria-labelledby="when-where-heading">
          <h2 id="when-where-heading">When and where</h2>
          {textField("city", "Wedding city")}
          <Field id="weddingDate" label="Wedding date" errors={errors.weddingDate}
            hint="This is your overall wedding date. Individual functions can have their own dates.">{(a11y) =>
            <input id="weddingDate" ref={dateInput} type="date" disabled={undecided} defaultValue={initialWedding.weddingDate ?? ""}
              onInput={(event) => {
                setPartialDate(event.currentTarget.validity.badInput);
                edit("weddingDate", event.currentTarget.value);
              }} {...a11y} />
          }</Field>
          <label className={common.checkbox}><input type="checkbox" checked={undecided} onChange={(event) => {
            const date = dateInput.current;
            if (!date) return;
            if (event.target.checked) previousDate.current = date.value;
            date.value = event.target.checked ? "" : previousDate.current;
            setUndecided(event.target.checked);
            setPartialDate(false);
            edit("weddingDate", date.value);
          }} />Date undecided</label>
          <Field id="timezone" label="Time zone" optional={false} errors={errors.timezone}>{(a11y) =>
            <select id="timezone" value={values.timezone} onChange={(event) => edit("timezone", event.target.value)} {...a11y}>
              {!weddingTimezones.some(([zone]) => zone === wedding.timezone) && <option value={wedding.timezone}>{wedding.timezone}</option>}
              {weddingTimezones.map(([zone, label]) => <option key={zone} value={zone}>{label} — {zone}</option>)}
            </select>
          }</Field>
        </section>
        <section className={styles.section} aria-labelledby="introduction-heading">
          <h2 id="introduction-heading">Introduction</h2>
          <Field id="introduction" label="Wedding introduction" hint="A short introduction for your wedding." errors={errors.introduction}>{(a11y) =>
            <textarea id="introduction" rows={4} maxLength={4000} value={values.introduction}
              aria-describedby={[a11y["aria-describedby"], "intro-count"].filter(Boolean).join(" ")}
              aria-invalid={a11y["aria-invalid"]} onChange={(event) => edit("introduction", event.target.value)} />
          }</Field>
          <p className={styles.counter} id="intro-count">{values.introduction.length.toLocaleString("en-IN")} / 4,000 characters</p>
        </section>
        <section className={styles.section} aria-labelledby="budget-heading">
          <h2 id="budget-heading">Overall budget</h2>
          <Field id="overallBudgetPaise" label="Overall wedding budget"
            hint="An approximate total in INR for planning. You can update it later." errors={errors.overallBudgetPaise}>{(a11y) =>
            <div className={styles.budget}>
              <span aria-hidden="true">₹</span>
              <input id="overallBudgetPaise" inputMode="decimal" maxLength={32} value={values.overallBudgetPaise}
                onChange={(event) => edit("overallBudgetPaise", event.target.value)} {...a11y} />
            </div>
          }</Field>
        </section>
      </fieldset>
      {errors._form?.length ? <p className={common.fieldError}>{errors._form.join(" ")}</p> : null}
      <div className={common.draftNotice}>
        <WeddingIcon kind="lock" />
        <p>{wedding.status === "DRAFT" ? "Your wedding is a draft. Guest access stays off. " : ""}Saving details does not send invitations.</p>
      </div>
      <div className={styles.saveStatus} role="status">{changed ? "Unsaved changes" : "No unsaved changes"}</div>
      <div className={`${common.formActions} ${styles.actions}`}>
        <button className="button" type="submit" disabled={Boolean(pending) || conflicting}>
          {pending === "save" ? "Saving…" : "Save changes"}
        </button>
        <Link className="text-link" href={dashboard}>Cancel</Link>
      </div>
    </form>
  </section>;
}
