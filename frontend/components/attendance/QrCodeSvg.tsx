"use client";

import React, { useMemo } from "react";
import { generateQrMatrix } from "@/lib/qrSvg";

interface QrCodeSvgProps {
  value: string;
  size?: number;
  className?: string;
}

export function QrCodeSvg({ value, size = 220, className }: QrCodeSvgProps) {
  const matrix = useMemo(() => generateQrMatrix(value || "BOOTCAMPOS"), [value]);
  const n = matrix.length;
  const quiet = 4;
  const viewSize = n + quiet * 2;

  return (
    <div
      className={className}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        width={size}
        height={size}
        shapeRendering="crispEdges"
        className="h-full w-full rounded-xl bg-white p-1"
        role="img"
        aria-label={`Session attendance QR code`}
      >
        <rect width={viewSize} height={viewSize} fill="#ffffff" />
        {matrix.map((row, r) =>
          row.map((dark, c) =>
            dark ? (
              <rect
                key={`${r}-${c}`}
                x={c + quiet}
                y={r + quiet}
                width={1}
                height={1}
                fill="#0f172a"
              />
            ) : null
          )
        )}
      </svg>
    </div>
  );
}
