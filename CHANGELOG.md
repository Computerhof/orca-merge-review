# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/de/1.1.0/) · Versionierung: [SemVer](https://semver.org/lang/de/).
Die Version steht nur in `orca-plugin.json`; `src/version.ts` muss ihr entsprechen (Test erzwingt das).
Breaking Change = Major: Umbenennung eines Requests/Events in `src/protocol.ts`, einer Einstellung, eines Befehls
oder einer Capability-Erweiterung, die Nutzer neu freigeben müssen.

## [Unreleased]

### Repository
- **Dependabot-Wartezeit:** `.github/dependabot.yml` setzt für `npm` und `github-actions` `cooldown: default-days: 7`.
  Dependabot schlägt Versions-Updates erst vor, wenn die Zielversion mindestens 7 Tage veröffentlicht ist (Schutz vor
  frisch kompromittierten Paketen). Security-Updates sind davon nicht betroffen.

### Dokumentation
- CONTRIBUTING: Release zum Arbeiten installieren, Dev-Plugin nur in einem eigenen Worktree; ein Versionswechsel im
  Dev-Ordner schaltet das Plugin bis zur neuen Freigabe ab.

## [0.5.1] - 2026-11-30

### Behoben
- **Eintippen nur in Terminals mit gemeldetem Agenten:** Merge & Review tippt einen Auftrag nur noch in ein Terminal,
  für das Orca einen Agenten gemeldet hat (Statusmeldung `agent.status.changed` für genau dieses Terminal bzw. sein
  Eintrag in `agents.list`). „Auftrag eintippen“ lehnt sonst mit Hinweis ab und bleibt angeboten. Eine fortgesetzte
  Session, die sich nach 45 s nicht gemeldet hat, bekommt den Auftrag nicht mehr blind eingetippt; das Panel bietet
  ihn stattdessen an.
- **Eingetippter Text ist für eine Shell neutral:** Was das Plugin in ein Terminal tippt, ist eine Zeile ohne
  Steuerzeichen; Zeichen mit Bedeutung für eine Shell (u. a. `` ` ``, `$`, `;`, `|`, `&`, Klammern, Anführungszeichen)
  erscheinen als gleich aussehende Vollbreite-Zeichen (`core/typeable.ts`). Das betrifft Branch-Namen,
  Commit-Betreffe, Pfade und die eigene Anmerkung; der Start-Auftrag eines neuen Agenten (`agent.launch`) bleibt
  unverändert.

### Geändert
- **Agenten-Prompts ohne Backticks:** Namen stehen in Anführungszeichen („feature“ bzw. “feature”), Befehle als
  Klartext; die Testausgabe im Reparatur-Auftrag ist mit `│` eingerückt statt in einem Markdown-Block.

### Repository
- **Typecheck schreibt keine `.js` mehr in `src/`:** Lief `npm run check` vor `orca plugin types .`, fehlte die
  geerbte `.orca/types/tsconfig.json` samt `noEmit`, und `tsc -p .` legte trotz Fehlern neben jede Quelle eine
  `.js`-Datei (nicht git-ignoriert, also leicht mit-committet). `tsconfig.json` setzt `noEmit` jetzt selbst.

## [0.5.0] - 2026-11-25

### Hinzugefügt
- **Rebase (E9/E10):** „Auf <Quelle> aktualisieren (Rebase)“ setzt den aktuellen Branch auf die Quelle, nicht
  interaktiv. Die Bestätigung nennt die neu geschriebenen Commits und warnt mit zweitem Klick, wenn welche schon
  gepusht sind (Force-Push nötig; das Plugin pusht nie). Auf dem Basis-Branch gesperrt (dort mergen).
- **Cherry-Pick (E11):** Mehrfachauswahl in der Liste der eingehenden Commits, „N Commit(s) übernehmen“ wendet sie in
  Historien-Reihenfolge mit `-x` an; Merge-Commits und schon enthaltene Commits werden abgelehnt.
- **Konflikte für alle drei Vorgänge:** Kopf mit „Commit 2 von 5 (abc123 Betreff)“, „Weiter“, „Commit überspringen“,
  „Rebase/Cherry-Pick abbrechen“. Die Seiten heißen beim Rebase richtig herum „Neue Basis“ und „Dein Commit“ (Git
  vertauscht ours/theirs), auch in der Tastenhilfe des Tabs. Parken, Tests danach, Rückgängig, Status-Leiste,
  „Agent löst Konflikte“ und der Palettenbefehl „Merge abschließen“ (setzt fort) gelten für alle drei.
- **Agenten-Schutz (E12):** Während eines Rebase oder Cherry-Pick sind `--abort`/`--continue`/`--skip`/`--quit`,
  neue Rebases/Picks und die Merge-Sperren aktiv; der Prompt-Hinweis nennt den Vorgang.
- **Windows-Hinweis:** Das Panel sagt während eines Vorgangs unter Windows, dass der Agenten-Schutz nur protokolliert,
  weil Orca die Ablehnung dort nicht weitergibt (stablyai/orca#49004, Issue #10). `RepoState.agentGuard`.
- Protokoll: `rebase.run`, `pick.run`, `op.continue`, `op.skip`; `merge.abort` bricht jeden Vorgang ab;
  `MergeInProgress` mit `kind`, `step`, `sides`, `branch`; `Comparison.rebase`.

### Behoben
- Die Erfolgsmeldung nach einem Merge verschwand sofort, weil das anschließende Neuvergleichen sie löschte.

## [0.4.0] - 2026-11-25

### Hinzugefügt
- **Englisch:** Panel, Review-Tab, Statusleiste, Meldungen, Ablehnungen des Agenten-Schutzes, Agenten-Prompts,
  Merge-Wächter und Markdown-Export folgen Orcas Sprache (Deutsch oder Englisch; andere Sprachen → Englisch). Das Panel
  meldet die Sprache dem Worker (`ui.locale`), der sie sich merkt. Texte stehen in Katalogen je Bereich
  (`src/i18n`, `*/messages.ts`); fehlende Übersetzungen fallen im Typecheck auf. Die deutschen Texte sind unverändert.
  Das Manifest bleibt deutsch (Orca übersetzt Plugin-Manifeste nicht).

## [0.3.1] - 2026-11-25

### Behoben
- **Agent ohne Auftrag wird sichtbar:** Startet das Plugin einen Agenten („Agent löst Konflikte“, „Agent repariert“,
  neue Anmerkung), schickte Orca 1.4.273 den Prompt nicht ab, wenn Claude Code im Auto-Modus statt Bypass startete;
  der Agent wartete leer. Der Worker achtet jetzt auf Orcas Statusmeldung: Hat der Agent nach 30 s nicht angefangen,
  zeigt das Panel „Der gestartete Agent hat seinen Auftrag nicht bekommen“ mit „Auftrag eintippen“. Automatisch tippt
  das Plugin nichts: Orca lässt Plugins nur im gerade offenen Workspace tippen, und die Agentenliste verrät nicht
  verlässlich, ob im Terminal schon ein Agent oder noch eine Shell läuft. Neue Requests `agent.retryPrompt`,
  `agent.dismissStalled`; `RepoState.stalledAgent`.
- **Panel hängt nicht mehr beim Laden:** Scheiterte das erste Laden, drehte sich der Ladekreis für immer. Jetzt
  erscheint der Fehler mit „Erneut laden“. Der Review-Tab zeigt den Fehler ebenfalls statt „Keine Daten“.
- **Zum Agenten:** Der Workspace wird vor dem Terminal gezeigt; klappt das Fokussieren nicht, steht der Grund im Log.

### Geändert
- **Große Repositories:** Die Tabellen im Panel (Dateien, Commits, Workspaces) zeigen je 200 Zeilen und laden beim
  Scrollen nach. Der Review-Tab baut beim Dateiwechsel nur den Inhalt neu; die Dateiliste zeigt 500 Einträge, der Diff
  3000 Zeilen, jeweils mit „Weitere … zeigen“.

### Repository
- **Öffentliche Commit-Identität erzwungen:** Der Pre-commit-Hook verlangt eine GitHub-noreply-Adresse, statt nur
  bekannte private Muster abzuweisen. Die CI prüft zusätzlich jeden neuen Commit (Autor, Committer,
  `Co-authored-by`, Namen und Commit-Text) mit `scripts/check-private.mjs --commits`, auch wenn er ohne Hook entstand.

## [0.3.0] - 2026-11-24

### Geändert (Bruch)
- **Testbefehl pro Projekt statt global:** Die Einstellung `testCommand` entfällt. Der Testbefehl gehört jetzt zum
  Orca-Projekt (gilt für alle seine Workspaces) und wird im Panel unter „Tests für <Projekt>“ festgelegt,
  gespeichert im Plugin-Speicher, nie im Repo. Das Plugin schlägt einen Befehl vor (package.json-Skripte
  `test`, `test:unit`, `test:ci` mit npm/pnpm/yarn/bun; `cargo test`, `go test ./...`, `deno test`, `pytest`,
  `dotnet test`, `make test`, Gradle, Maven) und übernimmt ihn erst auf Klick. Request `project.setTestCommand`;
  `RepoState.testCommand`, `suggestedTest`, `projectName` ersetzen `hasTestCommand`.

### Hinzugefügt
- **Änderungen parken und mergen:** Nicht committete Änderungen sperren den Merge nicht mehr stumm. Eine Karte
  nennt die Dateien; der Merge-Knopf parkt sie (git stash), merged und holt sie danach zurück, bei Konflikten nach
  Abschluss oder Abbruch. Hat der Merge dieselben Dateien geändert, bleiben sie geparkt und das Panel bietet
  „Zurückholen“ an, statt Konfliktmarker in deine Arbeit zu schreiben. `merge.run` nimmt `park`; neu
  `stash.restore`, `ui.sourceControl`, `RepoState.parked`.
- Knopf „Quellcodeverwaltung zeigen“ (Orcas Seitenleiste zum Committen).

### Behoben
- „Jetzt echt mergen“ nach einem Probe-Merge bot einen Merge an, den die Sperre dann ablehnte.
- Begründete Ablehnungen (z. B. „nicht committete Änderungen“) stehen jetzt auch im Plugin-Log (`refused: …`).

## [0.2.0] - 2026-11-24

### Hinzugefügt
- **Tests nach dem Merge:** Mit der Einstellung `testCommand` (z. B. `npm test`) laufen die Tests nach jedem
  erfolgreichen Merge und Abschluss im Hintergrund. Status-Leiste und Panel zeigen „Tests laufen …“, danach
  grün oder rot mit den letzten Zeilen. Bei Rot: „Agent repariert“ (startet einen Agenten mit der Ausgabe),
  „Im Terminal ansehen“, „Erneut“, und „Merge rückgängig“ bleibt erreichbar. Zeitlimit 15 Minuten.
- **Probe-Merge:** Merged die Quelle in einem versteckten Temp-Worktree und lässt dort die Tests laufen, ohne
  Arbeitsbaum, Index oder Branches anzufassen; danach wird alles entfernt. Ein `node_modules` des Repos wird
  verlinkt und vor dem Aufräumen selbst wieder entfernt. Danach „Jetzt echt mergen“.
- Requests `merge.probe`, `tests.run`, `tests.terminal`, `tests.fix`, `job.cancel`, `job.dismiss`; Event
  `job.changed`; `RepoState.job`, `RepoState.hasTestCommand`.
- **Workspaces des Projekts (Merge-Übersicht):** Auf dem Base-Workspace zeigt das Panel alle Workspaces des
  Projekts mit Agent-Status, Commits vor/hinter der Base und Vorhersage; bereite zuerst. Enter oder Doppelklick
  vergleicht. Ergebnisse sind pro Commit-Paar gecacht. Request `overview.list`, `RepoState.base`.
- **Speichern = gelöst:** Eine Konfliktdatei, die im Orca-Editor ohne Marker gespeichert wird, wird automatisch
  als gelöst markiert (`git add`), mit Hinweis im Panel. Einstellung `autoMarkResolved` (Standard: an).
- **Merge-Hinweis an Agenten:** Prompts an einen Agenten in einem Workspace mit laufendem Merge bekommen einen
  einzeiligen Hinweis vorangestellt (nicht abbrechen, nicht committen). Hook `agent.prompt.before`; folgt der
  Einstellung „Agenten-Schutz“.
- **Zum Agenten:** Knopf neben dem Agent-Status einer Quelle und in der Erfolgskarte nach dem Merge; fokussiert
  das Terminal des Agenten oder öffnet den Workspace. Request `agent.focus`.
- **Review-Tab:** übernimmt Schrift, Größe und Zeilenhöhe von Orcas Editor; Notizen bleiben pro Datei erhalten
  (auch ohne Agent-Workspace) und lassen sich mit Vergleich, Commits und Dateien als Markdown speichern.
- Panel-Event `conflict.autoResolved`.

## [0.1.1] - 2026-11-24

### Behoben
- **Agenten-Schutz griff während eines Merges nie:** Orca nennt Workspaces in Hooks mit seiner eigenen Kennung
  (`repoId::Pfad`), nicht mit der aus `workspace.list`. Das Plugin ordnet beide jetzt zu und prüft den
  Merge-Zustand direkt an Gits Markerdateien (`MERGE_HEAD`, `SQUASH_MSG`), auch in Workspaces, die das Plugin
  noch nie angesehen hat und in verlinkten Worktrees.
- Agenten-Schutz liest Befehle wie eine Shell: Text in Anführungszeichen (`git commit -m "… git rebase …"`) wird
  nicht mehr blockiert; `git -C . reset --hard`, `git.exe`, volle Pfade, `bash -c "…"`, `git push origin +main`,
  `git push -fu` und `git merge --quit` werden erkannt.
- Dateipfade gelten für Git wörtlich (`--literal-pathspecs`): „Als gelöst markieren“ für `src/[id].ts` fasst
  `src/i.ts` nicht mehr mit an.
- Dateien, die kein UTF-8 sind (z. B. Windows-1252), behalten beim Auflösen eines Blocks alle übrigen Bytes.
- Ungetrackte Dateien sperren den Merge-Knopf nicht mehr (Git meldet selbst, wenn eine im Weg ist).
- Umbenannte Dateien zeigen im Review-Tab den echten Diff statt „neue Datei“.
- „Fast-forward, wenn möglich“ übergibt `--ff`, unabhängig von `merge.ff` in der Git-Konfiguration.
- Commit-Anzahl stimmt auch über 200 Commits (Liste zeigt die neuesten 200).
- Branches ohne gemeinsame Historie werden als solche gemeldet statt „Git ist zu alt“.
- Review-Tab: schnelle Dateiwechsel und Tasten während laufender Anfragen zeigen oder lösen nichts Falsches mehr;
  ein Block, den ein Agent inzwischen geändert hat, wird nicht blind überschrieben (`expect`).
- Side-by-Side-Diff ohne leere Zusatzzeile am Ende; leere Konfliktseiten behalten CRLF.
- Merge und Commit dürfen bis 15 Minuten laufen (lange Git-Hooks); klarere Meldung bei zu großer Ausgabe oder Zeitüberschreitung.
- Requests ohne Eingabe (`plugin.request(name)`) stürzen nicht mehr ab.

### Geändert
- Weniger Git-Aufrufe: eine Ref-Liste pro Zustandsabfrage, ein `rev-list --left-right --count` pro Vergleich,
  die Status-Leiste fragt nur noch den Merge-Zustand ab, und Panel/Tab laden nach eigenen Aktionen und beim
  Workspace-Wechsel nicht mehr doppelt.
- Das Panel vergleicht neu, wenn sich der eigene Branch bewegt hat (z. B. nach einem Commit eines Agenten).
- Protokoll (abwärtskompatibel): `repo.fileDiff` nimmt optional `from`, `conflict.resolveHunk` optional
  `expect`; `RepoState.head`, `Comparison.ahead`, `MergePreview.unrelated` sind neu.

### Bekannt
- Mit Orca 1.4.271 und Claude Code im Modus „bypass permissions“ wurde ein vom Plugin abgelehntes Git-Kommando
  trotzdem ausgeführt (zweimal beobachtet; das Plugin-Log zeigt die Ablehnung). Ursache liegt außerhalb des
  Plugins und ist ungeklärt. Siehe SECURITY.md.

## [0.1.0] - 2026-11-23

### Hinzugefügt
- Seitenleisten-Panel mit drei Modi (Vergleichen · Konflikte lösen · Abschließen).
- Vergleich mit Orca-Workspaces desselben Projekts (inkl. Agent-Status), Branches und Remotes; Base vorausgewählt.
- Konfliktvorhersage per `git merge-tree --write-tree` (ohne Arbeitsbaum oder Refs zu ändern).
- Breiter Review-Tab (Custom Editor `*.mergereview`): Side-by-Side-Diff und Konfliktansicht mit Basis (diff3).
- Merge (Merge-Commit, Fast-forward, nur Fast-forward, Squash) mit Bestätigung in zwei Schritten; Abbrechen; Abschließen; Rückgängig direkt nach dem Merge.
- Konflikte pro Block lösen (Meins/Eingehend/Beide/Basis), ganze Datei von einer Seite, als gelöst markieren.
- Agenten: Anmerkung an den Agenten des Quell-Workspace (laufend, fortgesetzt oder neu); Agent löst Konflikte.
- Agenten-Schutz (Hook `agent.tool.before`): blockiert zerstörerische Git-Befehle während eines Merges und Force-Push.
- Merge-Wächter als Orca-Automation (optional).
- Status-Leiste, Paletten-Befehle mit Tastenkürzeln, Meldungen, Einstellungen.
- Repo-Hygiene: CI (Ubuntu + Windows), CodeQL, Dependency-Review, Secret-Scan, Dependabot, Privacy-Guard als Pre-commit-Hook.
