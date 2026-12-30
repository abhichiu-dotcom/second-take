import { useEffect, useRef, useState } from "react";
export function useWidth(start = 700) {
  const box = useRef<HTMLDivElement>(null), [w, set] = useState(start);
  useEffect(() => { const o = new ResizeObserver(([e]) => set(Math.max(260, e!.contentRect.width))); o.observe(box.current!); return () => o.disconnect(); }, []);
  return [box, w] as const;
}
