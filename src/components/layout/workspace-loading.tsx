import styles from "./workspace-loading.module.css";

type Variant = "workspace" | "weddings" | "dashboard" | "functions" | "tasks" | "vendors" | "households" | "gallery" | "albums" | "team" | "notifications" | "form" | "details" | "upload";
const listColumns: Partial<Record<Variant, number>> = { functions: 5, tasks: 6, vendors: 5, households: 5, albums: 3 };

function Shape({ width = "100%", className = "" }: { width?: string; className?: string }) {
  return <div className={`${styles.shape} ${className}`} style={{ width }} />;
}

function Heading({ action = true }: { action?: boolean }) {
  return <div className={styles.heading}><div className={styles.headingCopy}>
    <Shape width="6rem" className={styles.smallLine} />
    <Shape width="min(22rem, 80%)" className={styles.title} />
    <Shape width="min(28rem, 95%)" />
  </div>{action && <Shape width="9rem" className={styles.button} />}</div>;
}

function Toolbar({ search = true }: { search?: boolean }) {
  return <div className={styles.toolbar}>
    {search && <Shape className={styles.search} />}
    <Shape width="9rem" className={styles.button} />
    <Shape width="7rem" className={styles.button} />
  </div>;
}

function Table({ columns }: { columns: number }) {
  const gridTemplateColumns = `minmax(0, 1.8fr) repeat(${columns - 1}, minmax(0, 1fr))`;
  return <div className={styles.table}>
    <div className={styles.tableHeader} style={{ gridTemplateColumns }}>
      {Array.from({ length: columns }, (_, i) => <Shape key={i} width="65%" className={styles.smallLine} />)}
    </div>
    {Array.from({ length: 4 }, (_, row) => <div key={row} className={styles.tableRow} style={{ gridTemplateColumns }}>
      {Array.from({ length: columns }, (_, cell) => <div key={cell} className={styles.cell}>
        <Shape width={cell === 0 ? "85%" : "70%"} />
        {cell === 0 && <Shape width="55%" className={styles.smallLine} />}
      </div>)}
    </div>)}
  </div>;
}

function Cards({ count = 3 }: { count?: number }) {
  return <div className={styles.cards}>{Array.from({ length: count }, (_, i) => <div className={styles.card} key={i}>
    <Shape width="35%" className={styles.smallLine} /><Shape width="65%" className={styles.cardTitle} />
    <Shape width="80%" /><Shape width="55%" /><Shape width="45%" className={styles.button} />
  </div>)}</div>;
}

function FormFields({ count }: { count: number }) {
  return <div className={styles.form}>
    <div className={styles.fields}>{Array.from({ length: count }, (_, i) => <div className={styles.field} key={i}>
      <Shape width={i % 2 ? "5rem" : "7rem"} className={styles.smallLine} /><Shape className={styles.input} />
    </div>)}</div>
    {count > 2 && <div className={styles.field}><Shape width="6rem" className={styles.smallLine} /><Shape className={styles.textarea} /></div>}
    <div className={styles.formActions}><Shape width="8rem" className={styles.button} /><Shape width="5rem" /></div>
  </div>;
}

function ActivityRows({ team = false }: { team?: boolean }) {
  return <div className={styles.activity}>{Array.from({ length: 4 }, (_, i) => <div className={styles.activityRow} key={i}>
    <Shape width="2.5rem" className={styles.avatar} /><div className={styles.activityCopy}>
      <Shape width={i % 2 ? "60%" : "80%"} /><Shape width="40%" className={styles.smallLine} />
    </div>{team && <Shape width="4.5rem" className={styles.pill} />}
  </div>)}</div>;
}

/** Static presentation only: no data reads, placeholder values or interactive controls. */
export function WorkspaceLoading({ variant = "workspace", label = "workspace", fieldCount = 6 }: { variant?: Variant; label?: string; fieldCount?: number }) {
  const columns = listColumns[variant];
  return <section aria-busy="true" aria-label={`Loading ${label}`} className={styles.loading}>
    <span role="status" className={styles.srOnly}>Loading {label}…</span>
    <div aria-hidden="true">
      <Heading action={!(["form", "details", "notifications", "upload", "workspace", "dashboard"] as Variant[]).includes(variant)} />
      {columns ? <><Toolbar search={variant !== "albums"} /><Table columns={columns} /></> :
        variant === "gallery" ? <><Toolbar search={false} /><div className={styles.gallery}>{Array.from({ length: 8 }, (_, i) => <Shape className={styles.photo} key={i} />)}</div></> :
        variant === "dashboard" ? <><div className={styles.dashboard}><Cards /></div><div className={styles.sectionHeading}><Shape width="11rem" className={styles.cardTitle} /></div><ActivityRows /></> :
        variant === "weddings" ? <div className={styles.weddings}><Cards count={2} /></div> :
        variant === "form" ? <FormFields count={fieldCount} /> :
        variant === "upload" ? <div className={styles.form}><Shape width="55%" className={styles.input} /><Shape className={styles.dropzone} /><Shape width="9rem" className={styles.button} /></div> :
        variant === "team" || variant === "notifications" ? <ActivityRows team={variant === "team"} /> :
        variant === "details" ? <div className={styles.details}><Shape width="6rem" className={styles.pill} />{[0, 1, 2].map(i => <div className={styles.detailCard} key={i}><Shape width="35%" className={styles.cardTitle} /><Shape width="90%" /><Shape width="65%" /></div>)}</div> :
        <div className={styles.overview}><Shape width="75%" /><Shape width="55%" /><Shape width="65%" /></div>}
    </div>
  </section>;
}
