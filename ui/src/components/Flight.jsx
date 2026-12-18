import React from 'react';

// Illustration vectorielle du trajet d’un message.
export default function Flight() {
  return <svg aria-hidden="true" className="flight" viewBox="0 0 326 108" fill="none">
    <defs>
      <linearGradient id="wing" x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#ddd6ff"/><stop offset="1" stopColor="#8667fc"/>
      </linearGradient>
      <linearGradient id="trail"><stop stopColor="#947aff" stopOpacity="0"/><stop offset=".7" stopColor="#9582fc"/></linearGradient>
      <pattern id="dots" x="0" y="0" width="13" height="13" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r=".9" fill="#a693ff" opacity=".4"/>
      </pattern>
      <radialGradient id="dotFade"><stop stopColor="white"/><stop offset="1" stopColor="black"/></radialGradient>
      <mask id="fade"><ellipse cx="180" cy="54" rx="157" ry="58" fill="url(#dotFade)"/></mask>
    </defs>
    <rect width="326" height="108" fill="url(#dots)" mask="url(#fade)"/>
    <path d="M1 57C45 41 86 103 126 74C158 50 106 36 111 62C117 91 172 82 210 50" stroke="url(#trail)" strokeDasharray="5 6" strokeWidth="1.6" strokeLinecap="round"/>
    <g transform="translate(198 9) rotate(5 40 40)">
      <path fill="#6546cc" d="M27 46 32 70 75 5Z"/>
      <path fill="#947bf5" d="m32 70 15-15-10-5Z"/>
      <path fill="url(#wing)" d="M0 36 75 5 27 46Z"/>
      <path fill="#8662f5" d="m37 50 38-45-13 65Z"/>
      <path fill="url(#wing)" d="m37 50 38-45-13 65Z" opacity=".65"/>
      <path d="m37 50 38-45" stroke="#f5eeff" strokeWidth="1.1"/>
    </g>
    {[[177,28,6],[282,73,5],[162,92,3],[305,43,2],[86,38,3]].map(([x,y,r]) =>
      <path key={x} transform={'translate('+x+' '+y+') scale('+r+')'}
        d="M0 -1Q.08 -.1 1 0Q.1 .08 0 1Q-.1 .08 -1 0Q-.08 -.1 0 -1" fill="#a894ff"/>)}
  </svg>;
}
