interface QrVoucherGraphicProps {
  code: string;
}

/**
 * Deterministic crisp SVG matrix visual representing the voucher code for quick counter scanning.
 */
export function QrVoucherGraphic({ code }: QrVoucherGraphicProps) {
  const size = 9;
  const cells: Array<{ x: number; y: number }> = [];
  let hash = 2166136261;
  for (let i = 0; i < code.length; i++) {
    hash ^= code.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const isCorner = (x < 3 && y < 3) || (x > size - 4 && y < 3) || (x < 3 && y > size - 4);
      const isInner = (x === 1 && y === 1) || (x === size - 2 && y === 1) || (x === 1 && y === size - 2);
      const bit = ((hash >>> ((x * 7 + y * 13) % 31)) & 1) === 1;
      if (isCorner ? (x === 0 || x === 2 || x === size - 1 || x === size - 3 || y === 0 || y === 2 || y === size - 1 || y === size - 3 || isInner) : bit) {
        cells.push({ x, y });
      }
    }
  }

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="w-16 h-16 p-1.5 rounded-lg bg-[#F4F1EA] shrink-0"
      aria-label={`Voucher code matrix ${code}`}
    >
      {cells.map((c) => (
        <rect
          key={`${c.x}-${c.y}`}
          x={c.x}
          y={c.y}
          width={0.92}
          height={0.92}
          rx={0.14}
          fill="#0B1518"
        />
      ))}
    </svg>
  );
}
