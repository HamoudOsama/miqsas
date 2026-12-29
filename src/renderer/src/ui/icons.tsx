import type { SVGProps } from 'react'

type P = SVGProps<SVGSVGElement>

/*
 * أيقونات «مقصاص» على شبكة 12×12 بلونين: أساسي، وخافت (.b).
 * يُقرّب المقاس إلى مضاعف 12 حتى يبقى كل مربع بكسلات كاملة.
 */
const px = (solid: string, light: string) =>
  function Icon({ width = 24, height = 24, ...props }: P) {
    const s = (n: number | string) => Math.max(1, Math.round(Number(n) / 12)) * 12
    return (
      <svg viewBox="0 0 12 12" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true" {...props} width={s(width)} height={s(height)}>
        <path className="b" d={light} />
        <path d={solid} />
      </svg>
    )
  }

export const Play = px('M2 1h2v1h-2zM2 2h4v1h-4zM2 3h6v1h-6zM2 4h8v1h-8zM2 5h9v1h-9zM2 6h9v1h-9zM2 7h8v1h-8zM2 8h6v1h-6zM2 9h4v1h-4zM2 10h2v1h-2z', '')
export const Pause = px('M2 1h3v1h-3zM2 2h3v1h-3zM2 3h3v1h-3zM2 4h3v1h-3zM2 5h3v1h-3zM2 6h3v1h-3zM2 7h3v1h-3zM2 8h3v1h-3zM2 9h3v1h-3zM2 10h3v1h-3z', 'M7 1h3v1h-3zM7 2h3v1h-3zM7 3h3v1h-3zM7 4h3v1h-3zM7 5h3v1h-3zM7 6h3v1h-3zM7 7h3v1h-3zM7 8h3v1h-3zM7 9h3v1h-3zM7 10h3v1h-3z')
export const Scissors = px('M1 0h2v1h-2zM0 1h1v1h-1zM3 1h1v1h-1zM0 2h1v1h-1zM3 2h1v1h-1zM1 3h3v1h-3zM3 4h2v1h-2zM4 5h2v1h-2zM4 6h2v1h-2zM5 7h2v1h-2zM6 8h3v1h-3zM8 9h3v1h-3zM10 10h2v1h-2z', 'M10 1h2v1h-2zM8 2h3v1h-3zM6 3h3v1h-3zM5 4h2v1h-2zM3 7h2v1h-2zM1 8h3v1h-3zM0 9h1v1h-1zM3 9h1v1h-1zM0 10h1v1h-1zM3 10h1v1h-1zM1 11h2v1h-2z')
export const MarkIn = px('M0 1h4v1h-4zM0 2h2v1h-2zM0 3h2v1h-2zM0 4h2v1h-2zM0 5h2v1h-2zM0 6h2v1h-2zM0 7h2v1h-2zM0 8h2v1h-2zM0 9h2v1h-2zM0 10h4v1h-4z', 'M4 3h2v1h-2zM4 4h4v1h-4zM4 5h6v1h-6zM4 6h6v1h-6zM4 7h4v1h-4zM4 8h2v1h-2z')
export const Forward = px('M5 1h2v1h-2zM5 2h4v1h-4zM5 3h5v1h-5zM6 4h6v1h-6zM6 5h6v1h-6zM5 6h5v1h-5zM5 7h4v1h-4zM5 8h2v1h-2z', 'M0 1h2v1h-2zM0 2h4v1h-4zM0 3h5v1h-5zM0 4h6v1h-6zM0 5h6v1h-6zM0 6h5v1h-5zM0 7h4v1h-4zM0 8h2v1h-2z')
export const Bin = px('M4 0h4v1h-4zM1 1h10v1h-10zM1 2h10v1h-10zM3 5h2v1h-2zM7 5h2v1h-2zM3 6h2v1h-2zM7 6h2v1h-2zM3 7h2v1h-2zM7 7h2v1h-2zM3 8h2v1h-2zM7 8h2v1h-2z', 'M2 4h8v1h-8zM2 5h1v1h-1zM5 5h2v1h-2zM9 5h1v1h-1zM2 6h1v1h-1zM5 6h2v1h-2zM9 6h1v1h-1zM2 7h1v1h-1zM5 7h2v1h-2zM9 7h1v1h-1zM2 8h1v1h-1zM5 8h2v1h-2zM9 8h1v1h-1zM2 9h8v1h-8zM2 10h8v1h-8z')
export const Undo = px('M3 1h2v1h-2zM2 2h3v1h-3zM1 3h4v1h-4zM0 4h5v1h-5zM1 5h4v1h-4zM2 6h3v1h-3zM3 7h2v1h-2z', 'M5 3h4v1h-4zM5 4h5v1h-5zM8 5h3v1h-3zM9 6h2v1h-2zM9 7h2v1h-2zM8 8h3v1h-3zM3 9h7v1h-7zM3 10h6v1h-6z')
export const Folder = px('M0 4h12v1h-12zM0 5h12v1h-12zM0 6h12v1h-12zM0 7h12v1h-12zM0 8h12v1h-12zM0 9h12v1h-12zM0 10h11v1h-11z', 'M0 1h5v1h-5zM0 2h11v1h-11zM0 3h11v1h-11z')
export const Later = px('M0 3h8v1h-8zM0 4h8v1h-8zM0 5h8v1h-8zM0 6h8v1h-8zM0 7h8v1h-8zM0 8h8v1h-8zM0 9h8v1h-8zM0 10h8v1h-8z', 'M4 0h8v1h-8zM4 1h8v1h-8zM10 2h2v1h-2zM10 3h2v1h-2zM10 4h2v1h-2zM10 5h2v1h-2zM10 6h2v1h-2zM10 7h2v1h-2z')
export const Keep = px('M9 2h2v1h-2zM8 3h3v1h-3zM1 4h2v1h-2zM7 4h3v1h-3zM1 5h3v1h-3zM6 5h3v1h-3zM2 6h6v1h-6zM3 7h4v1h-4zM4 8h2v1h-2z', 'M1 0h9v1h-9zM1 1h10v1h-10zM1 2h8v1h-8zM1 3h7v1h-7zM3 4h4v1h-4zM10 4h1v1h-1zM4 5h2v1h-2zM9 5h2v1h-2zM1 6h1v1h-1zM8 6h3v1h-3zM1 7h2v1h-2zM7 7h4v1h-4zM1 8h3v1h-3zM6 8h5v1h-5zM1 9h10v1h-10zM1 10h10v1h-10z')
export const Volume = px('M5 0h2v1h-2zM4 1h3v1h-3zM0 2h7v1h-7zM0 3h7v1h-7zM0 4h7v1h-7zM0 5h7v1h-7zM0 6h7v1h-7zM0 7h7v1h-7zM4 8h3v1h-3zM5 9h2v1h-2z', 'M10 1h1v1h-1zM11 2h1v1h-1zM9 3h1v1h-1zM11 3h1v1h-1zM9 4h1v1h-1zM11 4h1v1h-1zM9 5h1v1h-1zM11 5h1v1h-1zM9 6h1v1h-1zM11 6h1v1h-1zM11 7h1v1h-1zM10 8h1v1h-1z')
export const Muted = px('M5 0h2v1h-2zM4 1h3v1h-3zM0 2h7v1h-7zM0 3h7v1h-7zM0 4h7v1h-7zM0 5h7v1h-7zM0 6h7v1h-7zM0 7h7v1h-7zM4 8h3v1h-3zM5 9h2v1h-2z', 'M8 3h1v1h-1zM11 3h1v1h-1zM9 4h2v1h-2zM9 5h2v1h-2zM8 6h1v1h-1zM11 6h1v1h-1z')
export const Tracks = px('M0 4h12v1h-12zM0 5h12v1h-12zM0 6h12v1h-12z', 'M0 1h8v1h-8zM0 2h8v1h-8zM0 8h10v1h-10zM0 9h10v1h-10z')
export const Sliders = px('M6 1h3v1h-3zM6 2h3v1h-3zM6 3h3v1h-3zM6 4h3v1h-3zM2 6h3v1h-3zM2 7h3v1h-3zM2 8h3v1h-3zM2 9h3v1h-3z', 'M0 2h6v1h-6zM9 2h3v1h-3zM0 3h6v1h-6zM9 3h3v1h-3zM0 7h2v1h-2zM5 7h7v1h-7zM0 8h2v1h-2zM5 8h7v1h-7z')
export const Keys = px('M1 2h2v1h-2zM4 2h2v1h-2zM7 2h2v1h-2zM10 2h1v1h-1zM1 3h2v1h-2zM4 3h2v1h-2zM7 3h2v1h-2zM10 3h1v1h-1zM1 5h1v1h-1zM3 5h2v1h-2zM6 5h2v1h-2zM9 5h2v1h-2zM1 6h1v1h-1zM3 6h2v1h-2zM6 6h2v1h-2zM9 6h2v1h-2zM2 8h8v1h-8z', 'M0 1h12v1h-12zM0 2h1v1h-1zM3 2h1v1h-1zM6 2h1v1h-1zM9 2h1v1h-1zM11 2h1v1h-1zM0 3h1v1h-1zM3 3h1v1h-1zM6 3h1v1h-1zM9 3h1v1h-1zM11 3h1v1h-1zM0 4h12v1h-12zM0 5h1v1h-1zM2 5h1v1h-1zM5 5h1v1h-1zM8 5h1v1h-1zM11 5h1v1h-1zM0 6h1v1h-1zM2 6h1v1h-1zM5 6h1v1h-1zM8 6h1v1h-1zM11 6h1v1h-1zM0 7h12v1h-12zM0 8h2v1h-2zM10 8h2v1h-2zM0 9h12v1h-12z')
export const Preview = px('M3 2h2v1h-2zM3 3h4v1h-4zM3 4h6v1h-6zM3 5h6v1h-6zM3 6h4v1h-4zM3 7h2v1h-2z', 'M0 0h3v1h-3zM9 0h3v1h-3zM0 1h1v1h-1zM11 1h1v1h-1zM0 2h1v1h-1zM11 2h1v1h-1zM0 3h1v1h-1zM11 3h1v1h-1zM0 4h1v1h-1zM11 4h1v1h-1zM0 5h1v1h-1zM11 5h1v1h-1zM0 6h1v1h-1zM11 6h1v1h-1zM0 7h1v1h-1zM11 7h1v1h-1zM0 8h1v1h-1zM11 8h1v1h-1zM0 9h3v1h-3zM9 9h3v1h-3z')
export const Close = px('M1 1h2v1h-2zM7 1h2v1h-2zM1 2h3v1h-3zM6 2h3v1h-3zM2 3h6v1h-6zM3 4h4v1h-4zM3 5h4v1h-4zM2 6h6v1h-6zM1 7h3v1h-3zM6 7h3v1h-3zM1 8h2v1h-2zM7 8h2v1h-2z', '')
export const Refresh = px('M9 0h1v1h-1zM8 1h2v1h-2zM7 2h3v1h-3zM6 3h4v1h-4zM0 7h4v1h-4zM0 8h3v1h-3zM0 9h2v1h-2zM0 10h1v1h-1z', 'M3 0h4v1h-4zM2 1h6v1h-6zM1 2h2v1h-2zM0 3h2v1h-2zM0 4h2v1h-2zM10 6h2v1h-2zM8 7h2v1h-2zM7 8h2v1h-2zM2 9h6v1h-6zM3 10h4v1h-4z')
export const Warning = px('M5 2h2v1h-2zM5 3h2v1h-2zM5 4h2v1h-2zM5 5h2v1h-2zM5 6h2v1h-2zM5 8h2v1h-2zM5 9h2v1h-2z', 'M5 0h2v1h-2zM5 1h2v1h-2zM4 2h1v1h-1zM7 2h1v1h-1zM4 3h1v1h-1zM7 3h1v1h-1zM3 4h2v1h-2zM7 4h2v1h-2zM3 5h2v1h-2zM7 5h2v1h-2zM2 6h3v1h-3zM7 6h3v1h-3zM2 7h8v1h-8zM1 8h4v1h-4zM7 8h4v1h-4zM1 9h4v1h-4zM7 9h4v1h-4zM0 10h12v1h-12z')
export const Check = px('M10 1h2v1h-2zM9 2h3v1h-3zM8 3h3v1h-3zM0 4h2v1h-2zM7 4h3v1h-3zM0 5h3v1h-3zM6 5h3v1h-3zM1 6h3v1h-3zM5 6h3v1h-3zM2 7h5v1h-5zM3 8h3v1h-3zM4 9h1v1h-1z', '')
export const MarkOut = px('M8 1h4v1h-4zM10 2h2v1h-2zM10 3h2v1h-2zM10 4h2v1h-2zM10 5h2v1h-2zM10 6h2v1h-2zM10 7h2v1h-2zM10 8h2v1h-2zM10 9h2v1h-2zM8 10h4v1h-4z', 'M6 3h2v1h-2zM4 4h4v1h-4zM2 5h6v1h-6zM2 6h6v1h-6zM4 7h4v1h-4zM6 8h2v1h-2z')
export const Backward = px('M5 1h2v1h-2zM3 2h4v1h-4zM2 3h5v1h-5zM0 4h6v1h-6zM0 5h6v1h-6zM2 6h5v1h-5zM3 7h4v1h-4zM5 8h2v1h-2z', 'M10 1h2v1h-2zM8 2h4v1h-4zM7 3h5v1h-5zM6 4h6v1h-6zM6 5h6v1h-6zM7 6h5v1h-5zM8 7h4v1h-4zM10 8h2v1h-2z')
export const Stack = px('M0 3h8v1h-8zM0 4h8v1h-8zM0 5h8v1h-8zM0 6h8v1h-8zM0 7h8v1h-8zM0 8h8v1h-8zM0 9h8v1h-8zM0 10h8v1h-8z', 'M4 0h8v1h-8zM4 1h8v1h-8zM10 2h2v1h-2zM10 3h2v1h-2zM10 4h2v1h-2zM10 5h2v1h-2zM10 6h2v1h-2zM10 7h2v1h-2z')
