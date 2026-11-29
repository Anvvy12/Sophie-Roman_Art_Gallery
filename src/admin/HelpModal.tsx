import { useEffect, useRef, type ReactNode } from 'react'

interface Section {
  title: string
  body: ReactNode
}

/** Справка по админке: что можно делать и как. Аккордеоны — нативные <details>. */
const SECTIONS: Section[] = [
  {
    title: 'Getting around',
    body: (
      <ul>
        <li>The admin shows the same grid visitors see on the site — what you see here is what goes live.</li>
        <li>
          <b>Sophie Roman</b> (top left) opens the public site.
        </li>
        <li>
          <b>↶ / ↷</b> undo and redo your last actions. Hover them to see what will be undone.
        </li>
        <li>
          <b>?</b> opens this help. <b>Sign out</b> ends your session.
        </li>
        <li>Upload progress appears in the header while files are being sent.</li>
      </ul>
    ),
  },
  {
    title: 'Adding a new work',
    body: (
      <ol>
        <li>
          Scroll to the end of the grid and click the <b>+ New work</b> tile.
        </li>
        <li>Pick the main photo, GIF or video — the card appears right away with it.</li>
        <li>The card’s editor opens automatically: give it a title, location and description.</li>
        <li>Add more photos or videos for the hover gallery (see below).</li>
      </ol>
    ),
  },
  {
    title: 'Editing a card',
    body: (
      <>
        <p>Click any card to open its editor. There you can change:</p>
        <ul>
          <li>
            <b>Title</b> — the large caption on the card. Required.
          </li>
          <li>
            <b>Location</b> — where the project took place, e.g. “Kyiv, Ukraine”. Shown as the second line.
          </li>
          <li>
            <b>Description</b> — technique, venue, year, e.g. “Personal art exhibition, TAM art space”.
          </li>
        </ul>
        <p>
          Press <b>Save</b> (or Enter in a field). If you try to close the editor with unsaved text, it will ask first.
        </p>
      </>
    ),
  },
  {
    title: 'Main photo or video',
    body: (
      <ul>
        <li>The main file is what the card shows by default and decides the card’s shape in the grid.</li>
        <li>
          Use <b>Replace main file</b> in the card editor to change it. The previous main file isn’t lost — it moves to
          the start of the hover gallery.
        </li>
        <li>Videos play automatically and silently while the card is on screen.</li>
        <li>
          Any hover file can become the main one with <b>Make main</b>.
        </li>
      </ul>
    ),
  },
  {
    title: 'Hover gallery',
    body: (
      <ul>
        <li>
          Files in the <b>On hover</b> section play one after another when a visitor points at the card. On phones they
          play while the card is on screen.
        </li>
        <li>
          <b>+ Add files</b> uploads several photos, GIFs or videos at once.
        </li>
        <li>Drag the thumbnails to change their order (on touch screens, press and hold first) — the numbers show the playing order.</li>
        <li>
          <b>✕</b> deletes a file (after you confirm). <b>Make main</b> swaps it with the main file.
        </li>
      </ul>
    ),
  },
  {
    title: 'Changing the order of cards',
    body: (
      <ul>
        <li>Drag a card and hover it over another one — the grid rearranges live, so you see the result before letting go.</li>
        <li>Release anywhere in the grid to keep the new order. Press Esc while dragging to cancel.</li>
        <li>
          On a phone or tablet: <b>press and hold</b> a card until it lifts, then move your finger. Near the top or bottom
          edge the page scrolls by itself. A quick swipe just scrolls the page.
        </li>
        <li>
          You can also open a card and use <b>← Earlier</b> / <b>Later →</b>.
        </li>
        <li>New cards are added at the end.</li>
      </ul>
    ),
  },
  {
    title: 'Undo and redo',
    body: (
      <>
        <p>
          Use <b>↶</b> / <b>↷</b> in the header, or <kbd>Ctrl</kbd>+<kbd>Z</kbd> and <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+
          <kbd>Z</kbd> (<kbd>⌘</kbd> on Mac). You can undo:
        </p>
        <ul>
          <li>card order and hover gallery order;</li>
          <li>title, location and description changes;</li>
          <li>switching the main file.</li>
        </ul>
        <p>
          Uploads and deletions can’t be undone — deleted files are removed from the server. That’s why deleting always
          asks for confirmation.
        </p>
      </>
    ),
  },
  {
    title: 'Supported files',
    body: (
      <ul>
        <li>Photos: JPG, PNG, WebP. Animations: GIF. Videos: MP4, WebM, MOV.</li>
        <li>Up to 100 MB per file (the hosting may set a lower limit).</li>
        <li>
          For a fast site, keep photos around 1500–2000 px on the long side and videos short (10–30 s). MP4 (H.264) works
          in every browser.
        </li>
      </ul>
    ),
  },
  {
    title: 'Signing in and password',
    body: (
      <ul>
        <li>Signing in requires ticking “I’m not a robot”.</li>
        <li>After 5 wrong passwords, sign-in is paused for 15 minutes.</li>
        <li>
          Forgot your password? Click <b>Forgot password?</b> on the sign-in page — a 6-digit code is emailed to the admin
          address. The code works for 15 minutes.
        </li>
        <li>Sign out when you’re done on a shared computer.</li>
      </ul>
    ),
  },
]

export function HelpModal({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    ref.current?.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      className="modal modal--help"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      aria-labelledby="help-title"
    >
      <div className="modal__body">
        <header className="modal__head">
          <div>
            <h2 id="help-title">How to use the admin</h2>
            <p className="admin__hint">Click a topic to expand it.</p>
          </div>
          <button type="button" className="btn btn--icon" onClick={() => ref.current?.close()} aria-label="Close help">
            ✕
          </button>
        </header>

        <div className="accordion">
          {SECTIONS.map((section, i) => (
            <details key={section.title} className="accordion__item" open={i === 0}>
              <summary className="accordion__title">{section.title}</summary>
              <div className="accordion__body">{section.body}</div>
            </details>
          ))}
        </div>
      </div>
    </dialog>
  )
}
