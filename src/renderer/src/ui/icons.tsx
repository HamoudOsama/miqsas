import type { ReactNode, SVGProps } from 'react'

/*
 * عائلة أيقونات «قصقصها»: أشكال مصمتة كأنها قُصت من ورق.
 * القواعد: شبكة 24، زوايا حادة، ركن واحد مقصوص بزاوية 45°، وطبقة ثانية أخف (‎.b‎) خلف الأولى.
 */
type P = SVGProps<SVGSVGElement>

const make = (children: ReactNode) =>
  function Icon(props: P) {
    return (
      <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true" {...props}>
        {children}
      </svg>
    )
  }

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.6, strokeLinejoin: 'miter' } as const

export const Play = make(<path d="M6 3v18l13.5-7.6v-2.8z" />)
export const Pause = make(
  <>
    <path d="M5 4h5v16H5z" />
    <path className="b" d="M14 4h2.5L19 6.5V20h-5z" />
  </>
)
export const Scissors = make(
  <>
    <path className="b" d="m8.2 7.6 13.3 9.6-3.6 1.5L6.6 9.9z" />
    <path d="m8.2 16.4 13.3-9.6-3.6-1.5L6.6 14.1z" />
    <circle cx="5.6" cy="6.9" r="2.7" {...line} strokeWidth={2.4} />
    <circle cx="5.6" cy="17.1" r="2.7" {...line} strokeWidth={2.4} />
  </>
)
export const MarkIn = make(
  <>
    <path d="M4 3h7v3H7v12h4v3H4z" />
    <path className="b" d="M11 7.5v9l8.5-3.8v-1.4z" />
  </>
)
export const MarkOut = make(
  <>
    <path d="M20 3h-7v3h4v12h-4v3h7z" />
    <path className="b" d="M13 7.5v9l-8.5-3.8v-1.4z" />
  </>
)
export const Forward = make(
  <>
    <path className="b" d="M3 5v14l8.5-6.2v-1.6z" />
    <path d="M12 5v14l8.5-6.2v-1.6z" />
  </>
)
export const Backward = make(
  <>
    <path className="b" d="M21 5v14l-8.5-6.2v-1.6z" />
    <path d="M12 5v14l-8.5-6.2v-1.6z" />
  </>
)
export const Bin = make(
  <>
    <path className="b" d="M5.5 9h13l-1.3 12H6.8z" />
    <path d="M9 2.5h6V5h3l2.5 2.5V9h-17V5H9z" />
    <path d="M9.2 11.5h1.9V18H9.4zM12.9 11.5h1.9l-.2 6.5h-1.7z" />
  </>
)
export const Undo = make(
  <>
    <path d="M10.5 2.5v10L2.8 8.2V6.8z" />
    <path className="b" d="M10 6.2h4.2a6.9 6.9 0 0 1 0 13.8H7v-3.2h7.2a3.7 3.7 0 0 0 0-7.4H10z" />
  </>
)
export const Folder = make(
  <>
    <path className="b" d="M2.5 4H10l2.2 2.5H21V19H2.5z" />
    <path d="M2.5 9.5H22v8L19 20.5H2.5z" />
  </>
)
export const Later = make(
  <>
    <path className="b" d="M9 3h9.5L21 5.5V15h-3.5V6.5H9z" />
    <path d="M3 8.5h12V21H5.5L3 18.5z" />
  </>
)
export const Keep = make(
  <>
    <path className="b" d="M4 2.5h11.5L20 7v14.5H4z" />
    <path d="m6.8 12.6 2-2 2.6 2.6 5-5.2 2 2-7 7.3z" />
  </>
)
export const Volume = make(
  <>
    <path d="M2.5 8.5H7l5.5-4.8v16.6L7 15.5H2.5z" />
    <path className="b" d="m15.4 8 1.9-1.9a8.3 8.3 0 0 1 0 11.8L15.4 16a5.6 5.6 0 0 0 0-8z" />
  </>
)
export const Muted = make(
  <>
    <path d="M2.5 8.5H7l5.5-4.8v16.6L7 15.5H2.5z" />
    <path className="b" d="m15 9.9 1.9-1.9 2 2 2-2L22.8 9.9l-2 2 2 2-1.9 1.9-2-2-2 2L15 13.9l2-2z" />
  </>
)
export const Tracks = make(
  <>
    <path className="b" d="M3 4h11v4H3zM3 16h14v4H3z" />
    <path d="M3 10h18v2.5L19.5 14H3z" />
  </>
)
export const Stack = make(
  <>
    <path className="b" d="M6 2.5h15.5V15H19V5H6z" />
    <path d="M2.5 7.5H17V18l-3 3H2.5z" />
  </>
)
export const Sliders = make(
  <>
    <path className="b" d="M3 6h18v2.4H3zM3 15.6h18V18H3z" />
    <path d="M13 3.2h4.5v6.4L15.9 11H13zM6.5 13H11v6.4l-1.6 1.6H6.5z" />
  </>
)
export const Keys = make(
  <>
    <path className="b" d="M2 5h20v11l-3 3H2z" />
    <path d="M5 8h2.6v2.6H5zM9.3 8h2.6v2.6H9.3zM13.6 8h5.4v2.6h-5.4zM6.5 13h11v2.6h-11z" />
  </>
)
export const Preview = make(
  <>
    <path className="b" d="M2 4h5v2.8H4.8v10.4H7V20H2zM22 4h-5v2.8h2.2v10.4H17V20h5z" />
    <path d="M9 6.8v10.4l7.2-4.4v-1.6z" />
  </>
)
export const Close = make(<path d="m5 7.2 2.2-2.2L12 9.8 16.8 5 19 7.2 14.2 12l4.8 4.8-2.2 2.2-4.8-4.8L7.2 19 5 16.8 9.8 12z" />)
export const Refresh = make(
  <>
    <path className="b" d="M12 3.5a8.5 8.5 0 0 0-8.4 9.9l3-.5a5.4 5.4 0 0 1 8.5-5.2l1.8-2.5A8.5 8.5 0 0 0 12 3.5z" />
    <path className="b" d="M12 20.5a8.5 8.5 0 0 0 8.4-9.9l-3 .5a5.4 5.4 0 0 1-8.5 5.2l-1.8 2.5a8.5 8.5 0 0 0 4.9 1.7z" />
    <path d="m14 2 7 .8-4 6.7zM10 22l-7-.8 4-6.7z" />
  </>
)
export const Warning = make(
  <>
    <path className="b" d="M10.6 2.5h2.8L23 21H1z" />
    <path d="M10.6 8.5h2.8l-.4 6.2h-2zM10.6 16.4h2.8V19h-2.8z" />
  </>
)
export const Check = make(<path d="m3.5 12.6 2.6-2.6 4 4 8-8.4 2.6 2.6-10.6 11z" />)
