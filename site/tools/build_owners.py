import json, urllib.request, time
RPC="https://rpc.mainnet.chain.robinhood.com"; C="0xebeea5e9b5483d53df59da10dd753ee5a33baa19"
own={}
b0=json.load(urllib.request.urlopen(urllib.request.Request(RPC,json.dumps({"jsonrpc":"2.0","id":1,"method":"eth_blockNumber","params":[]}).encode(),{"Content-Type":"application/json","User-Agent":"Mozilla/5.0"}),timeout=30))["result"]
for s in range(1,1301,10):
    batch=[{"jsonrpc":"2.0","id":i,"method":"eth_call","params":[{"to":C,"data":"0x6352211e"+hex(i)[2:].rjust(64,"0")},"latest"]} for i in range(s,min(s+10,1301))]
    for t in range(6):
        try:
            r=json.load(urllib.request.urlopen(urllib.request.Request(RPC,json.dumps(batch).encode(),{"Content-Type":"application/json","User-Agent":"Mozilla/5.0"}),timeout=30));break
        except Exception as e: time.sleep(2+t*2)
    for x in r: # a burned Clayson has no owner, so the call reverts: keep it under the zero address, where the cemetery finds it. Anything else is a real failure
        if "result" not in x and "revert" not in str(x.get("error")): raise SystemExit(f"#{x['id']}: {x.get('error')}")
        own[x["id"]]="0x"+(x["result"][-40:] if "result" in x else "0"*40)
    time.sleep(0.4)
w={}
for i,a in sorted(own.items()): w.setdefault(a.lower(),[]).append(i)
w["_block"]=int(b0,16)  # the page replays Transfer logs after this block, so holdings stay live
json.dump(w,open("site/world/owners.json","w"),separators=(",",":"))
h={a:len(v) for a,v in w.items() if a not in ("_block","0x"+"0"*40)}
json.dump(dict(sorted(h.items(),key=lambda x:-x[1])),open("site/world/holders.json","w"),separators=(",",":"))
print(len(own),len(w)-1,len(w.get("0xe7d8a2c008a24c9877447df0876af436ab217041",[])))
