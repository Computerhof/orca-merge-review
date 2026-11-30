# Architektur

```
orca-plugin.json        Manifest: Panel, Custom Editor, Befehle, Tastenkürzel, Status-Leiste,
                        Events, Hooks, Einstellungen, Capabilities. Einzige Quelle der Version.
src/
  types.ts              Reine Datentypen (kein Orca-Import): Kern, Worker, Panel, Tab
  protocol.ts           Vertrag Panel/Tab ↔ Worker (Requests, Events) per declare module 'orca'
  i18n/index.ts         Sprache (de/en): localeOf, setLocale, messages({ de, en }) – en ist gegen de typgeprüft
  panel.messages.ts     Texte des Panels · editor/messages.ts des Tabs · worker/messages.ts des Workers
                        core/messages.ts des Kerns (Ablehnungen, Agenten-Prompts, Export, Wächter-Gründe)
  core/                 ── kennt Orca nicht; läuft in CI mit reinem Node ──
    repo.ts             Git-Operationen: Zustand, Vergleich, merge-tree-Vorschau, Merge,
                        Abbruch, Abschluss, Undo, Konflikte (über GitRunner + FileAccess)
    conflicts.ts        Konfliktmarker lesen/auflösen (merge, diff3), Zeilenenden bleiben erhalten
    diffview.ts         Unified Patch → Side-by-Side-Zeilen
    gitGuard.ts         Agent-Toolaufruf → „zerstört das einen laufenden Merge/Rebase/Cherry-Pick?“ (synchron)
    prompts.ts          Texte für Agenten (Review-Anmerkung, Konfliktauftrag, Merge-Wächter, Merge-Hinweis)
    reviewExport.ts     Review als Markdown (Vergleich, Commits, Dateien, Notizen)
    readiness.ts        K10: Wie bereit ist ein Workspace? (Sortierung, Beschriftung)
    launchPrompt.ts     Hat ein gestarteter Agent angefangen? (Status „working“, Frist 30 s)
    typeable.ts         Text fürs Terminal: eine Zeile, Shell-Zeichen als Vollbreite-Zeichen
    testDetect.ts       Testbefehl aus den Projektdateien vorschlagen (nur Vorschlag)
  run/                  ── kennt Orca nicht; läuft in CI ──
    command.ts          Testbefehl ausführen: Exit-Code, letzte Zeilen, Zeitlimit, Abbruch (ganzer Prozessbaum)
    probe.ts            Probe-Merge im Temp-Worktree (+ Tests), räumt immer auf
  git/                  ── austauschbare Anbindung ──
    runner.ts           GitRunner-Schnittstelle + LocalGitRunner (execFile, keine Shell)
    files.ts            FileAccess auf das lokale Dateisystem (UTF-8, sonst verlustfrei latin1)
    mergeMarkers.ts     „Läuft hier ein Merge, Rebase oder Cherry-Pick?“ synchron aus den Markerdateien, für Hooks
  worker.ts             Nur Verdrahtung: Handler, Events, Hooks, Befehle
  worker/
    workspaces.ts       Orca-Workspace → Repo; Quellen (Geschwister-Workspaces, Branches, Remotes)
    handlers.ts         Request-Handler (dünn, UserError → Meldung im Panel)
    operations.ts       Merge/Rebase/Cherry-Pick: parken → ausführen → offen oder fertig (Undo, Zurückholen, Tests)
    monitor.ts          Merge-Zustand pro Workspace (Cache für Hook und Status-Leiste)
    reviewTab.ts        Hilfsdatei schreiben + editor.open
    agents.ts           Anmerkung zustellen (laufend → fortsetzen → neu), Warteschlange, Agent ohne Start-Prompt melden;
                        tippt nur in Terminals mit gemeldetem Agenten, immer über typeable()
    watch.ts            Merge-Wächter als Orca-Automation
    circles.ts          K13 Speichern = gelöst, K14 Merge-Hinweis im Prompt, K15 Zum Agenten
    overview.ts         K10: alle Workspaces des Projekts gegen die Base (gecacht pro Commit-Paar)
    jobs.ts             K11/K12: Tests und Probe-Merge als Hintergrund-Job pro Workspace (job.changed)
    projectTests.ts     Testbefehl pro Orca-Projekt (Plugin-Speicher) und Vorschlag
    memory.ts           Plugin-Speicher: letzte Quelle, Undo-Daten, beobachtete Quellen
    settings.ts         Einstellungen, synchron lesbar
  panel.tsx             Seitenleiste (Orca-Komponenten), Modi A/B/C
  editor/review.ts      Breiter Tab (Custom Editor, DOM), styles.ts
  testing/fixture.ts    Echte Temp-Repos für orca plugin test/check
test/*.spec.ts          Kern-Tests mit node:test gegen echtes Git (CI)
src/*.test.ts(x)        Worker-/Panel-Tests im Orca-Runtime (lokal)
scripts/check-private.mjs  Privacy-/Secret-Guard (Hook + CI)
```

## Datenfluss

1. Panel/Tab → `plugin.request(name, input)` → Worker-Handler → `Workspaces.resolve()` (Orca-Workspace → Pfad) → `Repo` (Git).
2. Nach jeder schreibenden Aktion plant der `Monitor` eine Auffrischung: Er aktualisiert die Status-Leiste und sendet `repo.changed` an alle offenen Panels und Tabs.
3. Auffrischung auch bei Workspace-Fokus (`workspace.changed`), Git-Befehlen von Agenten (`agent.tool.after`), Speichern während eines Merges (`editor.save.before`) und alle 20 s für den fokussierten Workspace.
4. Der Hook `agent.tool.before` entscheidet synchron (Orca gibt Hooks 2 s): Er bildet Orcas Hook-Kennung
   (`repoId::Pfad`) über die zuletzt geladene Workspace-Liste auf die `workspace.list`-ID ab und prüft Gits
   Markerdateien direkt im Arbeitsbaum, ohne Git zu starten.
5. Git läuft immer mit `--literal-pathspecs`; Pfade aus dem Panel sind nie Muster.

## Austauschbarkeit

Git läuft hinter `GitRunner`, Dateien hinter `FileAccess`. Eine Anbindung für SSH-Hosts wäre eine neue
Implementierung beider Schnittstellen. `Workspaces.resolve()` wählt sie anhand von `hostId`; Kern und Panel
bleiben unverändert.

## Sprache (seit 0.4.0)

Panel und Tab lesen Orcas UI-Sprache (`env.locale`, `orca.locale`); Deutsch bleibt Deutsch, alles andere wird
Englisch. Der Worker kennt die UI-Sprache nicht: Das Panel meldet sie mit `ui.locale`, der Worker merkt sie sich im
Plugin-Speicher und nutzt sie für Statusleiste, Meldungen, Ablehnungen, Agenten-Prompts und den Export, auch nach
einem Neustart. Texte stehen in einem Katalog pro Bereich (`messages({ de, en })`); fehlt eine Übersetzung oder
weicht ihre Parameterliste ab, schlägt der Typecheck fehl. Kataloge werden beim Lesen ausgewertet, nie in
Modul-Konstanten kopiert (sonst bliebe die Sprache stehen). Das Manifest (Befehls-, Einstellungs- und Paneltitel)
bleibt deutsch, weil Orca Manifeste nicht übersetzt. Ein Merge-Wächter wird an beiden Präfixen erkannt
(„Merge-Wächter: “, „Merge watch: “).
