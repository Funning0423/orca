import React from 'react'

export function RailSpecularRim(): React.JSX.Element {
  const id = React.useId()
  const rimId = `${id}-rim`
  return (
    <svg data-rail-rim="" aria-hidden="true">
      <defs>
        <linearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" data-rail-rim-stop="hi" />
          <stop offset="44%" data-rail-rim-stop="mid" />
          <stop offset="100%" data-rail-rim-stop="lo" />
        </linearGradient>
      </defs>
      <g stroke={`url(#${rimId})`} data-rail-rim-glow="">
        <rect data-rail-rim-rest="" x="8" y="24" rx="18" />
        <path />
      </g>
      <g stroke={`url(#${rimId})`} data-rail-rim-edge="">
        <rect data-rail-rim-rest="" x="8" y="24" rx="18" />
        <path />
      </g>
    </svg>
  )
}
