/** مقص بكسلي بإطارين، مفتوح ومغلق، يتبدلان في styles.css */
const down = {
  open: 'M1 0h2v1h-2zM8 0h2v1h-2zM0 1h1v1h-1zM3 1h1v1h-1zM7 1h1v1h-1zM10 1h1v1h-1zM0 2h1v1h-1zM3 2h1v1h-1zM7 2h1v1h-1zM10 2h1v1h-1zM1 3h3v1h-3zM7 3h3v1h-3zM3 4h2v1h-2zM6 4h2v1h-2zM4 5h3v1h-3zM4 6h1v1h-1zM6 6h1v1h-1zM4 7h3v1h-3zM3 8h2v1h-2zM6 8h2v1h-2zM2 9h2v1h-2zM7 9h2v1h-2zM2 10h1v1h-1zM8 10h1v1h-1z',
  shut: 'M2 0h2v1h-2zM7 0h2v1h-2zM1 1h1v1h-1zM4 1h1v1h-1zM6 1h1v1h-1zM9 1h1v1h-1zM1 2h1v1h-1zM4 2h1v1h-1zM6 2h1v1h-1zM9 2h1v1h-1zM2 3h3v1h-3zM6 3h3v1h-3zM4 4h3v1h-3zM4 5h3v1h-3zM4 6h1v1h-1zM6 6h1v1h-1zM4 7h3v1h-3zM4 8h3v1h-3zM4 9h3v1h-3zM5 10h1v1h-1z',
  pin: 'M5 6h1v1h-1z'
}
const right = {
  open: 'M1 0h2v1h-2zM0 1h1v1h-1zM3 1h1v1h-1zM0 2h1v1h-1zM3 2h1v1h-1zM9 2h2v1h-2zM1 3h4v1h-4zM8 3h2v1h-2zM4 4h5v1h-5zM5 5h1v1h-1zM7 5h1v1h-1zM4 6h5v1h-5zM1 7h4v1h-4zM8 7h2v1h-2zM0 8h1v1h-1zM3 8h1v1h-1zM9 8h2v1h-2zM0 9h1v1h-1zM3 9h1v1h-1zM1 10h2v1h-2z',
  shut: 'M1 1h2v1h-2zM0 2h1v1h-1zM3 2h1v1h-1zM0 3h1v1h-1zM3 3h1v1h-1zM1 4h9v1h-9zM4 5h2v1h-2zM7 5h4v1h-4zM1 6h9v1h-9zM0 7h1v1h-1zM3 7h1v1h-1zM0 8h1v1h-1zM3 8h1v1h-1zM1 9h2v1h-2z',
  pin: 'M6 5h1v1h-1z'
}

export function ShearsArt({ to, fill = 'var(--orange)', pin = 'var(--paper)' }: { to: 'down' | 'right'; fill?: string; pin?: string }) {
  const d = to === 'down' ? down : right
  return (
    <>
      <path className="open" d={d.open} fill={fill} />
      <path className="shut" d={d.shut} fill={fill} />
      <path d={d.pin} fill={pin} />
    </>
  )
}
