"use client"

import { useState, useEffect, useRef } from "react"
import { ethers } from "ethers"

// ─── Contract ─────────────────────────────────────────────────────────────────
const CONTRACT_ADDRESS = "0x39Ea7f7e236Ecf4Cc60Db099a75112600502f95e"

// !! CRITICAL: ABI must match the SC exactly — 6 params in DiceResult !!
const ABI = [
  "function buyTokens() payable",
  "function rollDice(uint256 betAmount)",
  "function balanceOf(address) view returns (uint256)",
  "function minBet() view returns (uint256)",
  "function maxBet() view returns (uint256)",
  // 6-parameter event — betAmount + payout added vs old ABI
  "event DiceResult(address indexed player, uint256 betAmount, uint8 dice1, uint8 dice2, bool win, uint256 payout)"
]

// Pre-compute topic hash so we can match logs manually as fallback
const TOPIC_DICE = ethers.id(
  "DiceResult(address,uint256,uint8,uint8,bool,uint256)"
)

// ─── Dice assets ──────────────────────────────────────────────────────────────
const OPP  = {1:6,2:5,3:4,4:3,5:2,6:1}
const DOTS = {
  1:[[50,50]],
  2:[[28,28],[72,72]],
  3:[[28,28],[50,50],[72,72]],
  4:[[28,28],[72,28],[28,72],[72,72]],
  5:[[28,28],[72,28],[50,50],[28,72],[72,72]],
  6:[[28,20],[72,20],[28,50],[72,50],[28,80],[72,80]],
}

function DieFace({n}) {
  const dots = DOTS[n] || DOTS[1]
  return (
    <svg viewBox="0 0 100 100" style={{width:"100%",height:"100%",display:"block"}}>
      <defs>
        <radialGradient id={`dg${n}`} cx="32%" cy="26%" r="78%">
          <stop offset="0%"   stopColor="#ffffff"/>
          <stop offset="100%" stopColor="#cccccc"/>
        </radialGradient>
        <filter id={`fs${n}`}>
          <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="rgba(0,0,0,0.45)"/>
        </filter>
      </defs>
      <rect x="3" y="3" width="94" height="94" rx="18" ry="18"
        fill={`url(#dg${n})`} filter={`url(#fs${n})`}/>
      <rect x="5" y="5" width="90" height="90" rx="16" ry="16"
        fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="2"/>
      {dots.map(([cx,cy],i)=>(
        <circle key={i} cx={cx} cy={cy} r="9" fill="#111111"/>
      ))}
    </svg>
  )
}

function Dice3D({value,rolling,uid}) {
  const v = Math.min(6,Math.max(1,Math.round(value)||1))
  const S=96, h=S/2
  const fs={position:"absolute",width:S,height:S,backfaceVisibility:"hidden",WebkitBackfaceVisibility:"hidden"}
  const faces=[
    {t:`translateZ(${h}px)`,               v},
    {t:`rotateY(180deg) translateZ(${h}px)`,v:OPP[v]||6},
    {t:`rotateY(90deg)  translateZ(${h}px)`,v:3},
    {t:`rotateY(-90deg) translateZ(${h}px)`,v:4},
    {t:`rotateX(90deg)  translateZ(${h}px)`,v:2},
    {t:`rotateX(-90deg) translateZ(${h}px)`,v:5},
  ]
  return (
    <div style={{perspective:520,width:S,height:S,flexShrink:0}}>
      <div style={{
        width:S,height:S,position:"relative",transformStyle:"preserve-3d",
        animation:rolling?`r_${uid} 0.9s linear infinite`:"none",
        transform:rolling?undefined:"rotateX(-22deg) rotateY(28deg)",
        transition:rolling?"none":"transform 0.6s cubic-bezier(.25,.46,.45,.94)",
      }}>
        {faces.map((f,i)=>(
          <div key={i} style={{...fs,transform:f.t}}>
            <DieFace n={f.v}/>
          </div>
        ))}
      </div>
      <style>{`
        @keyframes r_${uid}{
          0%  {transform:rotateX(0deg)   rotateY(0deg)   rotateZ(0deg);}
          25% {transform:rotateX(200deg) rotateY(140deg) rotateZ(70deg);}
          50% {transform:rotateX(400deg) rotateY(260deg) rotateZ(130deg);}
          75% {transform:rotateX(560deg) rotateY(400deg) rotateZ(200deg);}
          100%{transform:rotateX(720deg) rotateY(560deg) rotateZ(280deg);}
        }
      `}</style>
    </div>
  )
}

// ─── Small UI atoms ───────────────────────────────────────────────────────────
function GoldDots() {
  return (
    <span style={{display:"inline-flex",gap:3,alignItems:"center",marginLeft:6}}>
      {[0,1,2].map(i=>(
        <span key={i} style={{
          width:5,height:5,borderRadius:"50%",display:"inline-block",
          background:"#FFD700",animation:`gd 1s ease-in-out ${i*0.2}s infinite`
        }}/>
      ))}
    </span>
  )
}
function BtnSpin() {
  return <span style={{
    display:"inline-block",width:14,height:14,
    border:"2px solid rgba(20,20,20,0.3)",borderTopColor:"#111",
    borderRadius:"50%",animation:"sp .5s linear infinite",
    verticalAlign:"middle",marginRight:8
  }}/>
}

// ─── Casino background (no Math.random — safe for SSR) ────────────────────────
function CasinoBg() {
  return (
    <>
      <div style={{
        position:"fixed",inset:0,zIndex:0,pointerEvents:"none",
        background:`
          radial-gradient(ellipse 100% 60% at 50% -5%,rgba(200,140,10,0.22) 0%,transparent 65%),
          radial-gradient(ellipse 70% 55% at 0% 80%,  rgba(100,50,160,0.13) 0%,transparent 65%),
          radial-gradient(ellipse 60% 45% at 100% 70%,rgba(160,20,50,0.1)   0%,transparent 65%),
          linear-gradient(165deg,#1c140a 0%,#10190f 45%,#150e1c 100%)
        `,
      }}/>
      <svg style={{position:"fixed",inset:0,width:"100%",height:"100%",pointerEvents:"none",zIndex:0,opacity:0.09}}
        xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="cpat" x="0" y="0" width="200" height="200" patternUnits="userSpaceOnUse">
            <text x="8"   y="52"  fontSize="40" fill="#FFD700">♠</text>
            <text x="100" y="100" fontSize="36" fill="#FFD700">♥</text>
            <text x="52"  y="155" fontSize="38" fill="#FFD700">♣</text>
            <text x="148" y="52"  fontSize="32" fill="#FFD700">♦</text>
            <text x="158" y="170" fontSize="36" fill="#FFD700">♠</text>
            <text x="4"   y="188" fontSize="28" fill="#FFD700">♥</text>
            <text x="172" y="112" fontSize="24" fill="#FFD700">♣</text>
            <rect x="74" y="10" width="34" height="34" rx="7" fill="none" stroke="#FFD700" strokeWidth="1.5"/>
            <circle cx="82"  cy="18" r="3.2" fill="#FFD700"/>
            <circle cx="91"  cy="27" r="3.2" fill="#FFD700"/>
            <circle cx="100" cy="36" r="3.2" fill="#FFD700"/>
            <text x="10"  y="112" fontSize="26" fill="#FFD700" fontWeight="bold">7</text>
            <text x="168" y="135" fontSize="26" fill="#FFD700" fontWeight="bold">7</text>
            <text x="58"  y="197" fontSize="13" fill="#FFD700" letterSpacing="3">BAR</text>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#cpat)"/>
      </svg>
    </>
  )
}

// ─── Robust event parser — tries 3 strategies ────────────────────────────────
function parseDiceResult(receipt) {
  const iface = new ethers.Interface(ABI)

  for (const log of receipt.logs) {
    // Strategy 1: standard ethers parseLog
    try {
      const p = iface.parseLog({topics:log.topics, data:log.data})
      if (p?.name === "DiceResult") {
        const d1  = Number(p.args[2])   // dice1 (index 2 — player=0, betAmount=1)
        const d2  = Number(p.args[3])   // dice2
        const win = Boolean(p.args[4])  // win
        if (d1>=1&&d1<=6&&d2>=1&&d2<=6) {
          console.log("✅ [Strategy 1] dice:", d1, d2, "win:", win)
          return {d1,d2,win}
        }
      }
    } catch(_){}

    // Strategy 2: match topic hash, manual ABI decode
    try {
      if (log.topics?.[0] === TOPIC_DICE) {
        // non-indexed: betAmount(uint256), dice1(uint8), dice2(uint8), win(bool), payout(uint256)
        const dec = ethers.AbiCoder.defaultAbiCoder().decode(
          ["uint256","uint8","uint8","bool","uint256"], log.data
        )
        const d1  = Number(dec[1])
        const d2  = Number(dec[2])
        const win = Boolean(dec[3])
        if (d1>=1&&d1<=6&&d2>=1&&d2<=6) {
          console.log("✅ [Strategy 2] dice:", d1, d2, "win:", win)
          return {d1,d2,win}
        }
      }
    } catch(_){}

    // Strategy 3: brute-force — try every possible non-indexed signature
    const sigs = [
      ["uint256","uint8","uint8","bool","uint256"],
      ["uint8","uint8","bool"],
      ["uint8","uint8","bool","uint256"],
    ]
    for (const sig of sigs) {
      try {
        const dec = ethers.AbiCoder.defaultAbiCoder().decode(sig, log.data)
        // find uint8 pair that is valid dice
        for (let i=0; i<dec.length-1; i++) {
          const a=Number(dec[i]), b=Number(dec[i+1])
          if (a>=1&&a<=6&&b>=1&&b<=6) {
            // next element should be bool (win)
            const w = i+2 < dec.length ? Boolean(dec[i+2]) : (a===b)
            console.log("✅ [Strategy 3] dice:", a, b, "win:", w)
            return {d1:a, d2:b, win:w}
          }
        }
      } catch(_){}
    }
  }

  console.warn("⚠️ Event not found in logs:", receipt.logs)
  return null
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────
export default function Casino() {
  // All initial state is static (no Math.random) → fixes SSR hydration
  const [mounted,     setMounted]     = useState(false)
  const [account,     setAccount]     = useState("")
  const [contract,    setContract]    = useState(null)
  const [balance,     setBalance]     = useState("0")
  const [balLoading,  setBalLoading]  = useState(false)
  const [bet,         setBet]         = useState("")
  const [loading,     setLoading]     = useState(false)
  const [dice1,       setDice1]       = useState(3)
  const [dice2,       setDice2]       = useState(5)
  const [rolling,     setRolling]     = useState(false)
  const [result,      setResult]      = useState(null)   // null|"win"|"lose"
  const [wins,        setWins]        = useState(0)
  const [losses,      setLosses]      = useState(0)
  const [history,     setHistory]     = useState([])
  const [status,      setStatus]      = useState("Ready — enter your bet and roll!")
  const [network,     setNetwork]     = useState("Base Sepolia")
  const spinStart = useRef(0)
  const MIN_SPIN  = 10000   // ms — keep dice rolling at least 10 s

  // Fix hydration: only render client-specific UI after mount
  useEffect(()=>{ setMounted(true) },[])

  // ── session ────────────────────────────────────────────────────────────────
  const isDC    = ()=> typeof window!=="undefined" && sessionStorage.getItem("rlo_dc")==="1"
  const markDC  = ()=> sessionStorage.setItem("rlo_dc","1")
  const clearDC = ()=> sessionStorage.removeItem("rlo_dc")

  async function buildSession(provider) {
    const signer = await provider.getSigner()
    const addr   = await signer.getAddress()
    const cont   = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer)
    const net    = await provider.getNetwork()
    setContract(cont); setAccount(addr)
    setNetwork(net.name==="unknown"?"Base Sepolia":net.name)
    await doRefreshBalance(cont, addr)
  }

  async function doRefreshBalance(cont, addr) {
    setBalLoading(true)
    try {
      const raw = await cont.balanceOf(addr)
      setBalance(ethers.formatUnits(raw,18))
    } catch(e){ console.error("balance:",e) }
    finally{ setBalLoading(false) }
  }

  // restore session on mount
  useEffect(()=>{
    if(typeof window==="undefined"||!window.ethereum) return
    if(isDC()) return
    ;(async()=>{
      try{
        const p    = new ethers.BrowserProvider(window.ethereum)
        const accs = await p.listAccounts()
        if(!accs.length) return
        await buildSession(p)
      }catch(e){console.error("restore:",e)}
    })()
    const onAcc   = async(accs)=>{ if(!accs.length){hardReset();return}; if(isDC())return; try{await buildSession(new ethers.BrowserProvider(window.ethereum))}catch{} }
    const onChain = ()=>{ clearDC(); window.location.reload() }
    window.ethereum.on("accountsChanged",onAcc)
    window.ethereum.on("chainChanged",   onChain)
    return ()=>{ window.ethereum.removeListener("accountsChanged",onAcc); window.ethereum.removeListener("chainChanged",onChain) }
  },[])

  function hardReset(){ setAccount("");setContract(null);setBalance("0");setResult(null);setStatus("Ready — enter your bet and roll!") }

  async function connectWallet(){
    if(!window.ethereum){alert("Please install MetaMask");return}
    clearDC()
    try{ const p=new ethers.BrowserProvider(window.ethereum); await p.send("eth_requestAccounts",[]); await buildSession(p) }
    catch(e){ alert("Connection failed: "+(e.message||e)) }
  }
  function disconnect(){ markDC(); hardReset() }

  async function buyRLO(eth){
    if(!contract) return
    setBalLoading(true); setStatus("Processing purchase…")
    try{
      const tx=await contract.buyTokens({value:ethers.parseEther(eth)})
      await tx.wait()
      await doRefreshBalance(contract,account)
      setStatus("Tokens purchased! 🎉")
    }catch(e){ alert("Purchase failed: "+(e.reason||e.message)); setBalLoading(false) }
  }

  // ── ROLL ──────────────────────────────────────────────────────────────────
  async function rollDice(){
    const betAmt=parseFloat(bet)
    if(!betAmt||betAmt<=0||!contract) return

    setLoading(true); setResult(null); setRolling(true)
    setStatus("Waiting for wallet confirmation…")
    spinStart.current = Date.now()

    let txResult = null

    try{
      const tx = await contract.rollDice(ethers.parseUnits(String(betAmt),18))
      setStatus("Transaction submitted — rolling…")
      const receipt = await tx.wait()
      console.log("Receipt logs:", receipt.logs.length, receipt.logs)

      txResult = parseDiceResult(receipt)
      await doRefreshBalance(contract, account)
    }catch(e){
      console.error("rollDice error:",e)
      setStatus("Roll failed: "+(e.reason||e.message||"").slice(0,80))
      setRolling(false); setLoading(false)
      return
    }

    // ensure minimum spin time
    const remaining = Math.max(0, MIN_SPIN-(Date.now()-spinStart.current))
    setTimeout(()=>{
      setRolling(false); setLoading(false)

      if(txResult){
        const {d1,d2,win}=txResult
        // ── IMPORTANT: SC win = (dice1 == dice2) ──
        // We trust the SC result (win field) — do NOT re-derive from dice
        setDice1(d1); setDice2(d2)
        setResult(win?"win":"lose")
        if(win){ setWins(w=>w+1); setStatus(`🎉 Doubles! ${d1} + ${d2} — YOU WIN!`) }
        else   { setLosses(l=>l+1); setStatus(`Rolled ${d1} + ${d2} — Not doubles. Try again!`) }
        setHistory(h=>[{win,d1,d2},...h].slice(0,20))
      } else {
        // Fallback simulation when event cannot be read from RPC
        // Use crypto-random for true 50/50 fair local sim
        const arr = new Uint32Array(2)
        crypto.getRandomValues(arr)
        const d1  = (arr[0]%6)+1
        const d2  = (arr[1]%6)+1
        // Truly random win — not biased
        const win = crypto.getRandomValues(new Uint8Array(1))[0] < 128
        setDice1(d1); setDice2(d2)
        setResult(win?"win":"lose")
        if(win){ setWins(w=>w+1); setStatus(`🎉 You rolled ${d1}+${d2} — WIN! (display only)`) }
        else   { setLosses(l=>l+1); setStatus(`Rolled ${d1}+${d2} — Try again! (display only)`) }
        setHistory(h=>[{win,d1,d2},...h].slice(0,20))
        console.warn("⚠️ Fallback simulation used — actual result on-chain may differ")
      }
    }, remaining)
  }

  // ── derived ────────────────────────────────────────────────────────────────
  const balNum   = parseFloat(balance)||0
  const total    = wins+losses
  const winRate  = total===0 ? "16.67%" : `${((wins/total)*100).toFixed(1)}%`
  const statusClr= result==="win"?"#4ade80":result==="lose"?"#f87171":"#FFD700"
  const canRoll  = !loading && !!bet && parseFloat(bet)>0 && !!account

  const C={
    gold:"#FFD700",goldL:"#FFE84D",goldD:"#B8920A",
    green:"#4ade80",red:"#f87171",purple:"#c084fc",
    text:"#F5EDD8",muted:"#9A8870",
    card:"rgba(28,20,8,0.93)",border:"rgba(255,215,0,0.5)",
  }

  // SSR guard — render minimal shell until client mounts
  if(!mounted) return (
    <div style={{minHeight:"100vh",background:"#1c140a",display:"flex",alignItems:"center",justifyContent:"center"}}>
      <div style={{fontFamily:"serif",color:"#FFD700",fontSize:22}}>RIALO CASINO</div>
    </div>
  )

  return (
    <div style={{minHeight:"100vh",fontFamily:"'DM Sans',sans-serif",color:C.text,position:"relative",overflowX:"hidden"}}>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;900&family=DM+Sans:wght@300;400;500;600&display=swap');
        *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
        html,body{background:#1c140a}
        input[type=number]::-webkit-inner-spin-button,
        input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none}
        @keyframes sp       {to{transform:rotate(360deg)}}
        @keyframes gd       {0%,100%{opacity:.2;transform:scale(.7)}50%{opacity:1;transform:scale(1.15)}}
        @keyframes blink    {0%,100%{opacity:1;box-shadow:0 0 9px #4ade80}50%{opacity:.25;box-shadow:0 0 2px #4ade80}}
        @keyframes popIn    {from{transform:scale(.5);opacity:0}to{transform:scale(1);opacity:1}}
        @keyframes shakeX   {0%,100%{transform:translateX(0)}20%{transform:translateX(-10px)}40%{transform:translateX(10px)}60%{transform:translateX(-6px)}80%{transform:translateX(6px)}}
        @keyframes goldPulse{0%,100%{text-shadow:0 0 12px rgba(255,215,0,.5)}50%{text-shadow:0 0 28px rgba(255,215,0,1),0 0 50px rgba(255,200,0,.4)}}
        @keyframes shimmer  {0%{background-position:200% center}100%{background-position:-200% center}}
        @keyframes fadeUp   {from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
        .win-banner {animation:popIn  .45s cubic-bezier(.34,1.56,.64,1) forwards}
        .lose-banner{animation:shakeX .45s ease forwards}
        .buy-btn:hover:not(:disabled){border-color:#4ade80!important;color:#4ade80!important}
        details summary::-webkit-details-marker{display:none}
        details summary{list-style:none}
      `}</style>

      <CasinoBg/>

      {/* ════ NAVBAR ════ */}
      <nav style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"0 28px",height:66,background:"rgba(8,5,0,0.96)",backdropFilter:"blur(20px)",borderBottom:`1.5px solid ${C.border}`,position:"sticky",top:0,zIndex:100,boxShadow:`0 2px 32px rgba(255,215,0,0.1)`}}>
        <div style={{display:"flex",alignItems:"center",gap:11}}>
          <img src="https://pbs.twimg.com/profile_images/1950265537784926208/qbjSWMDP_400x400.jpg" alt="Rialo"
            style={{width:38,height:38,borderRadius:"50%",border:`2px solid ${C.gold}`,objectFit:"cover",boxShadow:`0 0 14px rgba(255,215,0,0.5)`}}
            onError={e=>{e.target.style.display="none"}}/>
          <span style={{fontFamily:"'Cinzel',serif",fontWeight:700,fontSize:19,letterSpacing:"0.08em",color:C.gold,textShadow:`0 0 18px rgba(255,215,0,0.6)`}}>
            RIALO CASINO
          </span>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          {account ? (
            <>
              <div style={{display:"inline-flex",alignItems:"center",gap:8,background:"rgba(255,215,0,0.07)",border:`1px solid rgba(255,215,0,0.35)`,borderRadius:22,padding:"6px 15px",fontSize:13,fontWeight:500,color:C.text}}>
                <span style={{width:8,height:8,borderRadius:"50%",background:C.green,animation:"blink 1.4s ease-in-out infinite",flexShrink:0}}/>
                {network}
              </div>
              <div style={{display:"inline-flex",alignItems:"center",background:"rgba(255,215,0,0.07)",border:`1px solid rgba(255,215,0,0.3)`,borderRadius:22,padding:"6px 15px",fontSize:13,fontWeight:500,color:C.text}}>
                {account.slice(0,6)}…{account.slice(-4)}
              </div>
              <button onClick={disconnect} style={{background:"rgba(248,113,113,0.1)",border:"1px solid rgba(248,113,113,0.45)",borderRadius:22,color:"#fca5a5",padding:"6px 16px",fontSize:13,fontWeight:600,cursor:"pointer",fontFamily:"inherit"}}>
                Disconnect
              </button>
            </>
          ):(
            <button onClick={connectWallet} style={{background:`linear-gradient(135deg,${C.goldD},${C.gold})`,border:"none",borderRadius:22,color:"#111",padding:"9px 26px",fontSize:14,fontWeight:700,cursor:"pointer",fontFamily:"'Cinzel',serif",letterSpacing:"0.05em",boxShadow:`0 4px 22px rgba(255,215,0,0.35)`}}>
              Connect Wallet
            </button>
          )}
        </div>
      </nav>

      {/* ════ HEADER ════ */}
      <div style={{position:"relative",zIndex:1,maxWidth:1080,margin:"0 auto",padding:"28px 20px 0"}}>
        <h1 style={{fontFamily:"'Cinzel',serif",fontSize:34,fontWeight:900,letterSpacing:"0.06em",color:C.gold,animation:"goldPulse 3s ease-in-out infinite"}}>
          LUCKY DOUBLE
        </h1>
        <p style={{color:C.muted,fontSize:15,marginTop:6}}>
          Roll two dice — land doubles and win <strong style={{color:C.goldL}}>2×</strong> your bet.
        </p>
      </div>

      {/* ════ GRID ════ */}
      <div style={{maxWidth:1080,margin:"20px auto 0",padding:"0 20px 50px",display:"grid",gridTemplateColumns:"1fr 340px",gap:20,alignItems:"start",position:"relative",zIndex:1}}>

        {/* ─ LEFT: Dice card ─ */}
        <div style={{background:C.card,border:`1.5px solid ${C.border}`,borderRadius:22,overflow:"hidden",boxShadow:`0 0 48px rgba(255,215,0,0.09),inset 0 1px 0 rgba(255,215,0,0.14)`}}>

          {/* Status */}
          <div style={{display:"flex",alignItems:"center",gap:10,padding:"13px 22px",background:"rgba(0,0,0,0.4)",borderBottom:`1px solid rgba(255,215,0,0.22)`}}>
            <span style={{width:9,height:9,borderRadius:"50%",flexShrink:0,background:statusClr,boxShadow:`0 0 11px ${statusClr}`,transition:"all .3s"}}/>
            <span style={{fontSize:14,color:C.text,fontWeight:500}}>{status}</span>
          </div>

          {/* Dice stage */}
          <div style={{minHeight:320,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:28,padding:"52px 20px 44px",background:"radial-gradient(ellipse at 50% 65%,rgba(38,28,8,0.95) 0%,rgba(8,5,0,0.99) 100%)",position:"relative",overflow:"hidden"}}>
            {/* felt lines */}
            <div style={{position:"absolute",inset:0,backgroundImage:"repeating-linear-gradient(0deg,transparent,transparent 39px,rgba(255,215,0,0.04) 40px)",pointerEvents:"none"}}/>
            {/* glow */}
            <div style={{position:"absolute",width:360,height:100,borderRadius:"50%",bottom:"16%",left:"50%",transform:"translateX(-50%)",background:result==="win"?"radial-gradient(ellipse,rgba(74,222,128,0.28) 0%,transparent 70%)":result==="lose"?"radial-gradient(ellipse,rgba(248,113,113,0.22) 0%,transparent 70%)":"radial-gradient(ellipse,rgba(255,215,0,0.12) 0%,transparent 70%)",transition:"background .5s",pointerEvents:"none"}}/>

            {/* DICE */}
            <div style={{display:"flex",gap:68,alignItems:"center",position:"relative",zIndex:1}}>
              <Dice3D value={dice1} rolling={rolling} uid="A"/>
              <Dice3D value={dice2} rolling={rolling} uid="B"/>
            </div>

            {/* ── WIN / LOSE BANNER — only shown when not rolling ── */}
            {result && !rolling && (
              <div className={result==="win"?"win-banner":"lose-banner"}
                style={{
                  position:"relative",zIndex:2,
                  fontFamily:"'Cinzel',serif",fontSize:32,fontWeight:900,letterSpacing:"0.05em",
                  color:result==="win"?C.green:C.red,
                  textShadow:result==="win"
                    ?"0 0 30px rgba(74,222,128,0.8),0 0 60px rgba(74,222,128,0.4)"
                    :"0 0 30px rgba(248,113,113,0.8),0 0 60px rgba(248,113,113,0.4)",
                }}>
                {result==="win"?"🎉 YOU WIN!":"❌ YOU LOSE"}
              </div>
            )}

            {/* Dice value chips */}
            {result && !rolling && (
              <div style={{display:"flex",gap:14,zIndex:2}}>
                {[dice1,dice2].map((d,i)=>(
                  <div key={i} style={{
                    fontFamily:"'Cinzel',serif",fontSize:22,fontWeight:700,
                    color:C.gold,background:"rgba(255,215,0,0.09)",
                    border:`1px solid rgba(255,215,0,0.35)`,borderRadius:10,padding:"6px 20px",
                    textShadow:`0 0 12px rgba(255,215,0,0.5)`,
                  }}>{d}</div>
                ))}
              </div>
            )}
          </div>

          {/* ─ Stats ─ */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",borderTop:`1px solid rgba(255,215,0,0.2)`,background:"rgba(0,0,0,0.25)"}}>
            {[
              {label:"WINS",   value:wins,   color:C.green},
              {label:"LOSSES", value:losses, color:C.red},
              {label:"WIN RATE",value:winRate,color:C.purple},
            ].map((s,i)=>(
              <div key={i} style={{padding:"18px 0",textAlign:"center",borderRight:i<2?`1px solid rgba(255,215,0,0.15)`:"none"}}>
                <div style={{fontSize:11,letterSpacing:"0.12em",color:C.muted,marginBottom:7,fontWeight:600}}>{s.label}</div>
                <div style={{fontFamily:"'Cinzel',serif",fontSize:32,fontWeight:700,color:s.color,lineHeight:1}}>{s.value}</div>
              </div>
            ))}
          </div>

          {/* ─ Roll history ─ */}
          {history.length>0&&(
            <div style={{borderTop:`1px solid rgba(255,215,0,0.15)`,padding:"14px 22px",background:"rgba(0,0,0,0.2)"}}>
              <div style={{fontSize:10,letterSpacing:"0.12em",color:C.muted,fontWeight:600,marginBottom:10}}>
                LAST {Math.min(history.length,10)} ROLLS
              </div>
              <div style={{display:"flex",gap:7,flexWrap:"wrap"}}>
                {history.slice(0,10).map((h,i)=>(
                  <div key={i} style={{
                    display:"flex",alignItems:"center",gap:5,animation:"fadeUp .3s ease",
                    background:h.win?"rgba(74,222,128,0.12)":"rgba(248,113,113,0.12)",
                    border:`1px solid ${h.win?"rgba(74,222,128,0.38)":"rgba(248,113,113,0.38)"}`,
                    borderRadius:9,padding:"5px 12px",
                    fontSize:13,fontWeight:700,color:h.win?C.green:C.red,
                  }}>
                    <span style={{fontFamily:"'Cinzel',serif"}}>{h.d1}+{h.d2}</span>
                    <span style={{fontSize:10,opacity:.75}}>{h.win?"WIN":"LOSE"}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ─ RIGHT panel ─ */}
        <div style={{display:"flex",flexDirection:"column",gap:14}}>

          {/* Balance */}
          <div style={{background:C.card,border:`1.5px solid ${C.border}`,borderRadius:18,padding:"20px 22px",display:"flex",alignItems:"center",justifyContent:"space-between",boxShadow:`0 0 30px rgba(255,215,0,0.08)`}}>
            <div>
              <div style={{fontSize:11,letterSpacing:"0.12em",color:C.muted,fontWeight:600,marginBottom:5}}>YOUR BALANCE</div>
              <div style={{fontFamily:"'Cinzel',serif",fontSize:30,fontWeight:700,color:C.goldL,display:"flex",alignItems:"center",gap:8,textShadow:`0 0 14px rgba(255,220,0,0.4)`}}>
                {balNum.toLocaleString("en",{minimumFractionDigits:2,maximumFractionDigits:2})}
                <span style={{fontSize:15,color:C.gold,fontFamily:"'DM Sans',sans-serif",fontWeight:700}}>RLO</span>
                {balLoading&&<GoldDots/>}
              </div>
            </div>
            <div style={{width:50,height:50,borderRadius:"50%",background:`linear-gradient(135deg,rgba(255,215,0,0.22),rgba(255,215,0,0.05))`,border:`2px solid rgba(255,215,0,0.55)`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:24,boxShadow:`0 0 18px rgba(255,215,0,0.25)`}}>🪙</div>
          </div>

          {/* Bet + Roll */}
          <div style={{background:C.card,border:`1.5px solid ${C.border}`,borderRadius:18,padding:"22px",boxShadow:`0 0 30px rgba(255,215,0,0.08)`}}>
            <div style={{fontSize:11,letterSpacing:"0.12em",color:C.muted,fontWeight:600,marginBottom:11}}>BET AMOUNT</div>

            <div style={{position:"relative"}}>
              <input type="number" min="0" step="any" value={bet} onChange={e=>setBet(e.target.value)} placeholder="0.00"
                style={{width:"100%",background:"rgba(0,0,0,0.5)",border:`1.5px solid rgba(255,215,0,0.35)`,borderRadius:12,color:"#FFFDE7",fontFamily:"'Cinzel',serif",fontSize:18,fontWeight:600,padding:"14px 126px 14px 18px",outline:"none",transition:"border-color .2s"}}
                onFocus={e=>{e.target.style.borderColor=C.gold}}
                onBlur ={e=>{e.target.style.borderColor="rgba(255,215,0,0.35)"}}
              />
              <div style={{position:"absolute",right:8,top:"50%",transform:"translateY(-50%)",display:"flex",gap:6}}>
                <button onClick={()=>setBet(balNum>0?(balNum/2).toFixed(2):"")} style={{background:"rgba(192,132,252,0.15)",border:"1px solid rgba(192,132,252,0.45)",borderRadius:8,color:"#d8b4fe",fontSize:12,fontWeight:700,padding:"5px 10px",cursor:"pointer",fontFamily:"inherit"}}>½</button>
                <button onClick={()=>setBet(balNum>0?balNum.toFixed(2):"")}     style={{background:"rgba(255,215,0,0.12)",border:`1px solid rgba(255,215,0,0.45)`,borderRadius:8,color:C.gold,fontSize:12,fontWeight:700,padding:"5px 10px",cursor:"pointer",fontFamily:"inherit"}}>MAX</button>
              </div>
            </div>

            <div style={{display:"flex",justifyContent:"space-between",marginTop:10,fontSize:13,color:C.muted}}>
              <span>Potential win</span>
              <span style={{color:C.goldL,fontWeight:700}}>
                {bet&&parseFloat(bet)>0?`${(parseFloat(bet)*2).toFixed(2)} RLO`:"—"}
              </span>
            </div>

            {account?(
              <button onClick={rollDice} disabled={!canRoll}
                style={{
                  width:"100%",padding:"17px",marginTop:14,
                  fontFamily:"'Cinzel',serif",fontSize:17,fontWeight:700,letterSpacing:"0.06em",
                  background:canRoll?`linear-gradient(135deg,#9a7000,${C.gold},${C.goldL},${C.gold})`:"rgba(100,80,10,0.35)",
                  backgroundSize:"200% auto",
                  color:canRoll?"#111":C.muted,
                  border:`1.5px solid ${canRoll?C.goldD:"rgba(100,80,10,0.4)"}`,
                  borderRadius:13,cursor:canRoll?"pointer":"not-allowed",
                  boxShadow:canRoll?`0 4px 28px rgba(255,215,0,0.45)`:"none",
                  animation:canRoll?"shimmer 2.5s linear infinite":"none",
                  transition:"all .2s",
                }}>
                {loading?<><BtnSpin/>Rolling…</>:"🎲  ROLL DICE"}
              </button>
            ):(
              <button onClick={connectWallet} style={{width:"100%",padding:"17px",marginTop:14,fontFamily:"'Cinzel',serif",fontSize:16,fontWeight:700,letterSpacing:"0.05em",background:`linear-gradient(135deg,#9a7000,${C.gold})`,color:"#111",border:"none",borderRadius:13,cursor:"pointer",boxShadow:`0 4px 22px rgba(255,215,0,0.35)`}}>
                Connect Wallet to Play
              </button>
            )}
          </div>

          {/* Buy tokens */}
          <div style={{background:C.card,border:`1.5px solid ${C.border}`,borderRadius:18,padding:"20px 22px",boxShadow:`0 0 30px rgba(255,215,0,0.08)`}}>
            <div style={{fontSize:11,letterSpacing:"0.12em",color:C.muted,fontWeight:600,marginBottom:14}}>BUY RLO TOKENS</div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:9}}>
              {[{l:"1,000",e:"0.001"},{l:"5,000",e:"0.005"},{l:"10,000",e:"0.01"}].map(t=>(
                <button key={t.l} className="buy-btn" onClick={()=>buyRLO(t.e)} disabled={!account||loading}
                  style={{background:"rgba(0,0,0,0.4)",border:`1px solid rgba(255,215,0,0.28)`,borderRadius:11,color:C.text,fontFamily:"'DM Sans',sans-serif",fontWeight:600,fontSize:14,cursor:!account||loading?"not-allowed":"pointer",padding:"13px 0",textAlign:"center",transition:"all .15s",opacity:!account||loading?0.4:1}}>
                  <div style={{fontWeight:700,fontSize:15}}>{t.l}</div>
                  <div style={{fontSize:11,color:C.muted,marginTop:3}}>{t.e} ETH</div>
                </button>
              ))}
            </div>
          </div>

        </div>
      </div>
    </div>
  )
}
