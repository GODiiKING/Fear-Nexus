from tlib import *
srv = serve(GAME_DIR, 8816)
errors=[]
def mk_enemy(pg, x, y, hp=5, boss=False, extra=""):
    pg.evaluate(f"""(()=>{{ const e=new Component(172,186,enemySprite,{x},{y},'image'); initEnemyState(e); e.maxHp={hp}; e.hp={hp}; {'e.isBoss=true;' if boss else ''} {extra} enemies.push(e); }})()""")
def step(pg,n): pg.evaluate(f"for(let i=0;i<{n};i++) updateGameArea()")

with sync_playwright() as p:
    b,ctx,pg = open_game(p, 8816, errors)
    ev(pg,"GameLoop.pause('t'); spawnCountdown=1e9")
    print("# 3.6 PERK STORE audit")
    # each perk: cost, soul deduction, rank, scaling, max, real effect
    for key,(base,mx) in {"healthRegen":(100,16),"magicRegen":(100,16),"mobDamage":(120,16),"bossDamage":(150,16),"damageMitigation":(150,10),"cooldownReduction":(200,10),"xpGain":(120,10)}.items():
        ev(pg,f"PerkManager.trees.{key}.level=0; PerkManager.trees.{key}.cost={base}; PerkManager.trees.{key}.apply(); PlayerStats.souls={base+50}")
        ev(pg,f"PerkStoreManager.buyPerk('{key}')")
        r=ev(pg,f"[PerkManager.trees.{key}.level, PlayerStats.souls, PerkManager.trees.{key}.cost]")
        check(f"perk {key}: buys rank 1, deducts exactly {base}, next cost x1.25", r==[1,50,int(base*1.25)], str(r))
    ev(pg,"PlayerStats.souls=10; ")
    r0=ev(pg,"PerkManager.trees.healthRegen.level")
    ev(pg,"PerkStoreManager.buyPerk('healthRegen')")
    check("perk purchase with too few souls: refused, nothing deducted", ev(pg,"[PerkManager.trees.healthRegen.level,PlayerStats.souls]")==[r0,10])
    ev(pg,"PerkManager.trees.xpGain.level=10; PlayerStats.souls=99999; PerkStoreManager.buyPerk('xpGain')")
    check("perk at max rank refuses purchase and keeps souls", ev(pg,"[PerkManager.trees.xpGain.level,PlayerStats.souls]")==[10,99999])
    # reset perks for real effect tests
    ev(pg,"Object.values(PerkManager.trees).forEach(t=>{t.level=0;t.cost=t.baseCost;t.apply()})")
    # health / magic regen: +N per 5 s game time
    ev(pg,"PerkManager.trees.healthRegen.level=3; PerkManager.trees.healthRegen.apply(); PerkManager.trees.magicRegen.level=2; PerkManager.trees.magicRegen.apply(); player.hp=50; player.magic=50; passiveRegenTimer=0; clearEnemies(); spawnCountdown=1e9")
    step(pg,250)
    check("Celestial Vitality rank 3: +3 HP per 5 s of game time", ev(pg,"player.hp")==53, str(ev(pg,"player.hp")))
    check("Astral Attunement rank 2: +2 MP per 5 s of game time", ev(pg,"player.magic")==52, str(ev(pg,"player.magic")))
    ev(pg,"clearEnemies(); spawnCountdown=1e9")
    # mob / boss damage
    ev(pg,"PerkManager.trees.mobDamage.level=2; PerkManager.trees.mobDamage.apply(); PerkManager.trees.bossDamage.level=1; PerkManager.trees.bossDamage.apply(); clearEnemies(); spawnCountdown=1e9")
    mk_enemy(pg,0,0,10); mk_enemy(pg,0,0,50,True)
    ev(pg,"damageEnemy(enemies[0], BALANCE.baseShotDamage, {bonus:true}); damageEnemy(enemies[1], BALANCE.baseShotDamage, {bonus:true})")
    check("Horde Cleaver rank 2: minion takes 1+2 damage", ev(pg,"enemies[0].hp")==7)
    check("Titan Slayer rank 1: boss takes 1+2 damage", ev(pg,"enemies[1].hp")==47)
    ev(pg,"clearEnemies(); spawnCountdown=1e9")
    # mitigation
    ev(pg,"PerkManager.trees.damageMitigation.level=4; PerkManager.trees.damageMitigation.apply(); player.hp=100; damagePlayer(10)")
    check("Cosmic Shell rank 4 (20%): 10 damage becomes 8", ev(pg,"player.hp")==92, str(ev(pg,"player.hp")))
    # cooldown reduction
    ev(pg,"PerkManager.trees.cooldownReduction.level=4; PerkManager.trees.cooldownReduction.apply(); abilitySystem.data.square.charges=0; abilitySystem.chargeTimer=0")
    step(pg,401)
    check("Time Warp rank 4 (20%): ability charge returns after 8 s instead of 10 s", ev(pg,"abilitySystem.data.square.charges")==1, str(ev(pg,"abilitySystem.data.square.charges")))
    # xp
    ev(pg,"PerkManager.trees.xpGain.level=4; PerkManager.trees.xpGain.apply(); PlayerStats.xp=0; PlayerStats.xpToNext=1000; PlayerStats.addXP(10)")
    check("Starlight Wisdom rank 4 (+20%): 10 xp becomes 12", abs(ev(pg,"PlayerStats.xp")-12)<1e-9, str(ev(pg,"PlayerStats.xp")))
    check("perk panel shows rank / cost / effect text", (lambda: (ev(pg,"PerkStoreManager.updateUI(), document.getElementById('effect-mobDamage').textContent"))!="" )())
    ev(pg,"Object.values(PerkManager.trees).forEach(t=>{t.level=0;t.cost=t.baseCost;t.apply()}); PlayerStats.xpToNext=20; PlayerStats.xp=0")

    print("# 3.7 UPGRADE STORE audit")
    costs = ev(pg,"Object.fromEntries(Object.entries(UpgradeManager.defs).map(([k,v])=>[k,v.cost]))")
    check("every upgrade has a Soul cost", all(v>0 for v in costs.values()) and len(costs)==7, str(costs))
    ev(pg,"UpgradeManager.owned={}; PlayerStats.souls=10000; PlayerStats.kills=0; PlayerStats.healthKills=0; PlayerStats.magicKills=0; RoundManager.round=1")
    st = ev(pg,"Object.fromEntries(Object.keys(UpgradeManager.defs).map(k=>[k,UpgradeManager.state(k)]))")
    check("requirements locked at start (lifesteal/manasteal/aura/zone/astra/asmodeus), revival open", st=={"lifesteal":"locked","manasteal":"locked","revival":"available","sanguineAura":"locked","manaZone":"locked","astra":"locked","asmodeus":"locked"}, str(st))
    s0=ev(pg,"PlayerStats.souls"); ev(pg,"UpgradeManager.selectUpgrade('lifesteal')")
    check("locked upgrade cannot be bought (no souls spent)", ev(pg,"[PlayerStats.souls,UpgradeManager.has('lifesteal')]")==[s0,False])
    ev(pg,"UpgradeManager.selectUpgrade('revival')")
    check("Revival purchase: souls -250, owned", ev(pg,"[PlayerStats.souls,UpgradeManager.has('revival')]")==[s0-250,True])
    ev(pg,"UpgradeManager.selectUpgrade('revival')")
    check("owned upgrade cannot be bought twice", ev(pg,"PlayerStats.souls")==s0-250)
    ev(pg,"PlayerStats.souls=100; UpgradeManager.owned={}; PlayerStats.healthKills=2; UpgradeManager.selectUpgrade('lifesteal')")
    check("unlocked but unaffordable: refused, souls unchanged", ev(pg,"[PlayerStats.souls,UpgradeManager.has('lifesteal')]")==[100,False])
    ev(pg,"PlayerStats.souls=1000; UpgradeManager.selectUpgrade('lifesteal')")
    check("Lifesteal: unlocked by 2 health-ability kills, -150 souls", ev(pg,"[PlayerStats.souls,UpgradeManager.has('lifesteal')]")==[850,True])
    check("Sanguine Aura now unlocked (requires Lifesteal)", ev(pg,"UpgradeManager.state('sanguineAura')")=="available")

    # revival gameplay
    ev(pg,"UpgradeManager.owned={revival:true}; clearEnemies(); GameLoop.pause('t'); player.hp=0; PlayerStats.maxHealth=100; gameOver=false;")
    step(pg,1)
    check("Revival: lethal damage -> back at 50% HP, not game over, consumed", ev(pg,"[player.hp,gameOver,UpgradeManager.has('revival')]")==[50,False,False], str(ev(pg,"[player.hp,gameOver,UpgradeManager.has('revival')]")))
    ev(pg,"player.hp=0"); step(pg,1)
    check("second death ends the game", ev(pg,"gameOver")==True)
    ev(pg,"gameOver=false; player.hp=100; hideUI(); showUI()")

    # Sanguine aura: every 2nd health cast
    ev(pg,"UpgradeManager.owned={sanguineAura:true}; abilitySystem.data.square.casts=0; abilitySystem.data.square.charges=3; clearEnemies(); spawnCountdown=1e9; canShoot=true; bulletActive=false; player.hp=100")
    mk_enemy(pg,640-86+60,360-93,10)   # near player
    mk_enemy(pg,1000,100,10)           # far
    ev(pg,"abilitySystem.use('square')")
    check("Aura: 1st health cast has no pulse", ev(pg,"enemies[0].hp")==10)
    ev(pg,"canShoot=true; bulletActive=false; abilitySystem.use('square')")
    near=ev(pg,"enemies[0].hp"); far=ev(pg,"enemies[1].hp")
    check("Aura: 2nd health cast damages nearby enemy (2), spares far one", near==8 and far==10, f"near={near} far={far}")
    check("Aura draws a visible ring effect", ev(pg,"Effects.items.some(i=>i.kind==='ring')"))
    ev(pg,"clearEnemies(); Effects.reset()")

    # Mana zone
    ev(pg,"UpgradeManager.owned={manaZone:true}; abilitySystem.zone={still:0,active:false,shotTimer:0,phase:0}; moveForward=false; moveBackwards=false; clearEnemies(); spawnCountdown=1e9")
    mk_enemy(pg,640-86+150,360-93,5)
    step(pg,149)
    check("Mana Zone: not active before 3 s standing still", ev(pg,"abilitySystem.zone.active")==False)
    step(pg,2)
    check("Mana Zone: active after 3 s standing still", ev(pg,"abilitySystem.zone.active")==True)
    h0=ev(pg,"enemies[0].hp"); ev(pg,"enemies[0].canMove=false"); step(pg,60)
    check("Mana Zone: automatically damages nearby enemies", ev(pg,"enemies.length===0 || enemies[0].hp")<h0 or ev(pg,"enemies.length")==0)
    ev(pg,"moveForward=true"); step(pg,2)
    check("Mana Zone: moving cancels the zone (old code never detected movement)", ev(pg,"abilitySystem.zone.active")==False)
    ev(pg,"moveForward=false; clearEnemies()")

    # Astra
    print("# 3.11 Astra (left mouse)")
    ev(pg,"UpgradeManager.owned={}; RoundManager.round=1; PlayerStats.souls=1000")
    ev(pg,"UpgradeManager.selectUpgrade('astra')")
    check("Astra locked before Round 2", ev(pg,"UpgradeManager.has('astra')")==False)
    ev(pg,"RoundManager.round=2; UpgradeManager.selectUpgrade('astra')")
    check("Astra purchase at Round 2: -300 souls, unlocked", ev(pg,"[UpgradeManager.has('astra'),PlayerStats.souls]")==[True,700])
    check("Astra HUD indicator visible", not ev(pg,"document.getElementById('astra-indicator').classList.contains('hidden')"))
    check("Astra card text mentions LEFT click (old text said right click)", "LEFT" in ev(pg,"UpgradeManager.defs.astra.desc"))
    ev(pg,"clearEnemies(); spawnCountdown=1e9; player.magic=100; abilitySystem.astraCooldown=0; canShoot=true; bulletActive=false; RoundManager.round=2")
    mk_enemy(pg,900,300,6); mk_enemy(pg,500,300,6); mk_enemy(pg,900,60,6)
    ev(pg,"GameLoop.resume('t')")      # loop is really running for the real mouse click
    pg.mouse.move(1000, 370)
    pg.mouse.click(1000, 370, button="left"); pg.wait_for_timeout(60)
    ev(pg,"GameLoop.pause('t')")
    hps = ev(pg,"enemies.map(e=>e.hp)")
    check("LEFT click with Astra ready fires the beam: costs NO magic, cooldown started", ev(pg,"player.magic")==100 and ev(pg,"abilitySystem.astraCooldown")>0, f"magic={ev(pg,'player.magic')}")
    check("Astra hits the enemy on the beam line, spares the ones behind / off-line", hps==[6,6] and ev(pg,"enemies.length")==2, str(hps))
    check("Astra gave visual feedback (beam + flash class)", ev(pg,"Effects.items.some(i=>i.kind==='beam')") and ev(pg,"document.getElementById('game-container').classList.contains('fx-astra')"))
    check("Astra consumed the click: no normal bullet fired", ev(pg,"canShoot")==True and ev(pg,"bulletActive")==False)
    # Wait: gameplay loop is paused by 't' so mouse handler requires isGameplayActive -> the click above only worked if loop running
    ev(pg,"GameLoop.resume('t')"); 
    b.close()
print("errors:", errors)
summary()
