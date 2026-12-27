import { memo } from "react";
// Original pixel portraits. A shared silhouette, with a different costume per agent.
const colors = [
  ["#8253de", "#ad89ff", "#50288d"],
  ["#3097dc", "#7fd9ff", "#205997"],
  ["#e58b2f", "#ffca62", "#a94c25"],
  ["#44ad81", "#87e3ae", "#286849"],
  ["#e36658", "#ffada1", "#90343e"],
  ["#e8a331", "#ffe88c", "#ac6426"],
  ["#9799bc", "#dfdef4", "#626384"],
  ["#47995a", "#99d86d", "#266847"],
  ["#dd699f", "#ffb8d5", "#983669"],
  ["#467c95", "#98c4da", "#364960"],
];
const costumes = [
  // wizard
  [
    "          ###",
    "        ##pL#",
    "       #pLp#",
    "      #pLpp#",
    "     #pLpppD#",
    "     #pppDpD#",
    "    #GGGGGGGD#",
    "  ##LLLppppppD##",
    " #pLppppppDDDDDD#",
    "  ##DDDDDDDDDD##",
  ],
  // knight
  [
    "       ####",
    "      #pLLp#",
    "      #ppD##",
    "     ##DD####",
    "    #LWWWLLLp#",
    "   #LWWLpppppD#",
    "   #LWLLpppppD#",
    "   #DDDDDDDDDD#",
    "  #WWLLLLLppppD#",
    "  #ppppppppDDDD#",
  ],
  // fox
  [
    "",
    "  ##          ##",
    "  #p#        #p#",
    "  #pL#      #Lp#",
    "  #pW########Wp#",
    "  #pWLppppppLWp#",
    "  #pppLpppppppD#",
    "  #ppppLppppppD#",
    "  #pppppppppppD#",
    " #DWWWppppppWWWD#",
  ],
  // frog
  [
    "",
    "",
    "",
    "   ###      ###",
    "  #LLL#    #LLL#",
    " #LW#WL####LW#WL#",
    " #pW#WLppppLW#Wp#",
    " #pLLLppppppLLLp#",
    " #pLpppppppppppD#",
    "  #DDppppppppDD#",
  ],
  // red hood
  [
    "",
    "        ###",
    "       #LLp#",
    "     ##ppppD#",
    "    #LLpppppD#",
    "   #LLpppppppD#",
    "  #LLppppppppDD#",
    "  #LppppppppppD#",
    "  #ppppDDDDpppD#",
    "  #ppDDDDDDDDpD#",
  ],
  // crown
  [
    "",
    "        ##",
    "   ##  #GG#  ##",
    "   #G##GWWG##G#",
    "   #GGGGGGGGGG#",
    "   #GGRGGGGRGG#",
    "   #DDDDDDDDDD#",
    "  #LLLppppppppD#",
    "  #LppppppppppD#",
    "  #ppDDDDDDDDpD#",
  ],
  // rabbit
  [
    "    ##      ##",
    "   #WW#    #WW#",
    "   #WR#    #RW#",
    "   #WR#    #RW#",
    "   #WR#    #RW#",
    "   #WW######WW#",
    "   #WWWWWWWWWW#",
    "  #WWWWWWWWWWWL#",
    "  #WWWWWWWWWWWL#",
    "  #LWWLLLLLLWWL#",
  ],
  // ranger
  [
    "",
    "            ###",
    "          ##RR#",
    "        ##pR##",
    "      ##LLp#",
    "    ##LLpppD#",
    "   #LLppppppD#",
    "   #LppppppppD#",
    "  #GGGGGGGGGGGD#",
    " #LLppppppppppDD#",
  ],
  // axolotl
  [
    "",
    "",
    "",
    "",
    "  ##          ##",
    "  #p# ###### #p#",
    " #Lp##LLLLLL##pL#",
    "  #pLpppppppppD#",
    "##ppLppppppppppp##",
    "#LpDDDDDDDDDDDDpL#",
  ],
  // cat
  [
    "",
    "",
    "   ##        ##",
    "   #p#      #p#",
    "   #pR######Rp#",
    "   #pRDppppDRp#",
    "   #DDppppppDD#",
    "  #DpLLppppppDD#",
    "  #DpppppppppDD#",
    "  #DpDDDDDDDDDD#",
  ],
];
const body = [
  "  #pKWWWWWWWWKD#",
  "  #pWKKWWWWKKWD#",
  "  #DWKKWWWWKKWD#",
  "   #WRRWWWWRRW#",
  "    ##WWWWWW##",
  "   #Lp##GG##pD#",
  "   #pLpDGGDppD#",
  "   #DDppppppDD#",
  "    ##KK##KK##",
];
function Portrait({ index, size = 46 }: { index: number; size?: number }) {
  const n = Math.max(0, index) % 10;
  const [p, L, D] = colors[n];
  const map: Record<string, string> = {
    p,
    L,
    D,
    "#": "#292331",
    K: "#292331",
    W: "#fff5da",
    G: "#ffce55",
    R: "#f48c8e",
  };
  const rows = [...costumes[n], ...body];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 19"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {Object.keys(map).map((k) => (
        <path
          key={k}
          fill={map[k]}
          d={rows
            .flatMap((row, y) =>
              [...row].map((c, x) =>
                c === k ? "M" + x + " " + y + "h1v1h-1Z" : "",
              ),
            )
            .join("")}
        />
      ))}
    </svg>
  );
}

export const Sprite = memo(Portrait);
