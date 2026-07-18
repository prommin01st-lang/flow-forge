#!/usr/bin/env bash
# dev.sh — รัน Flow Forge ครบทั้งสองฝั่งด้วยคำสั่งเดียว
#
#   โมเดล AI : model/serve.py  → http://localhost:8000/generate
#   frontend : vite dev server → http://localhost:5173
#
# ใช้งาน:
#   ./dev.sh          รันทั้งคู่ (โหลด LoRA adapter จริง, กิน VRAM ~1.4GB)
#   ./dev.sh --mock   รันเฉพาะ frontend — AI จะตกไปใช้ MockProvider ในเบราว์เซอร์
#
# กด Ctrl+C ครั้งเดียว = ปิดทั้งสองฝั่ง
# หมายเหตุ: ปิด script นี้ก่อนเทรนโมเดล — ตอนเทรนกิน VRAM เกือบเต็ม 6GB

set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PY="$HERE/../iron-coach-th/.venv/bin/python"   # venv ใช้ร่วมกับ iron-coach-th
LOGS="$HERE/logs"
MODEL_PORT=8000
WEB_PORT=5173

MOCK=0
[[ "${1:-}" == "--mock" ]] && MOCK=1

# แต่ละตัวรันด้วย setsid → เป็นหัวของ process group ตัวเอง (pgid == pid)
# จำเป็นเพราะ npm แตกลูกเป็น sh -c vite → node vite; kill เฉพาะ pid แม่ไม่ถึงหลาน
# ต้อง kill ทั้งกลุ่มด้วย `kill -- -pid` ไม่งั้น vite ค้างยึดพอร์ตไว้
# (ห้ามตั้งชื่อตัวแปรนี้ว่า GROUPS — bash สงวนไว้เก็บ group id ของ user, assign ไม่เข้า)
CHILD_PGIDS=()

spawn() {  # spawn <logfile> <cmd...> — คืน pid (== pgid) ผ่านตัวแปร SPAWNED
  local log=$1; shift
  setsid "$@" >"$log" 2>&1 &
  SPAWNED=$!
  CHILD_PGIDS+=("$SPAWNED")
}

spawn_tty() {  # เหมือน spawn แต่ปล่อย output ออกหน้าจอ (ใช้กับตัวสตรีม log)
  setsid "$@" &
  SPAWNED=$!
  CHILD_PGIDS+=("$SPAWNED")
}

cleanup() {
  trap - INT TERM EXIT
  # ถ้ายังไม่ได้สตาร์ทอะไร (เช่นตายตอนเช็คพอร์ต) ก็ไม่ต้องพ่นข้อความปิด
  [[ ${#CHILD_PGIDS[@]} -eq 0 ]] && return
  echo ""
  echo ">> กำลังปิด..."
  for pgid in "${CHILD_PGIDS[@]}"; do
    kill -- -"$pgid" 2>/dev/null
  done
  wait 2>/dev/null
  echo ">> ปิดเรียบร้อย"
}
trap cleanup INT TERM EXIT

# เช็คว่าพอร์ตถูกใช้อยู่ไหม (ใช้ /dev/tcp ของ bash ไม่ต้องพึ่ง lsof/ss)
port_busy() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

die() { echo "!! $1" >&2; exit 1; }

mkdir -p "$LOGS"
cd "$HERE" || die "เข้า $HERE ไม่ได้"

# ---------- ตรวจของก่อนรัน ----------
[[ -d "$HERE/node_modules" ]] || die "ยังไม่ได้ลง dependency — รัน: cd flow-forge && npm install"

port_busy "$WEB_PORT" && die "พอร์ต $WEB_PORT ถูกใช้อยู่แล้ว (vite รันค้างอยู่?) — ปิดก่อนแล้วค่อยรันใหม่"

if [[ $MOCK -eq 0 ]]; then
  [[ -x "$PY" ]] || die "ไม่พบ venv ที่ $PY — สร้างตาม README ของ iron-coach-th ก่อน"
  [[ -d "$HERE/model/output/final_adapter" ]] || die "ไม่พบ adapter ที่ model/output/final_adapter — เทรนก่อน หรือใช้ ./dev.sh --mock"
  port_busy "$MODEL_PORT" && die "พอร์ต $MODEL_PORT ถูกใช้อยู่แล้ว (serve.py รันค้างอยู่?) — ปิดก่อนแล้วค่อยรันใหม่"
fi

# ---------- 1) โมเดล AI ----------
MODEL_PID=""
if [[ $MOCK -eq 1 ]]; then
  echo ">> โหมด --mock: ข้ามโมเดลจริง (frontend จะใช้ MockProvider)"
else
  echo ">> เริ่มโมเดล AI (โหลด base + adapter ~1-2 นาที)..."
  # -u = ไม่ buffer stdout ไม่งั้น log ไม่โผล่ตอน redirect ลงไฟล์
  spawn "$LOGS/model.log" "$PY" -u "$HERE/model/serve.py"
  MODEL_PID=$SPAWNED

  # รอจนพอร์ตเปิด (เช็คพอร์ตตรงๆ เชื่อถือได้กว่ารอข้อความใน log)
  for _ in $(seq 1 180); do
    port_busy "$MODEL_PORT" && break
    kill -0 "$MODEL_PID" 2>/dev/null || { echo "!! โมเดลตายระหว่างโหลด — 20 บรรทัดท้ายของ log:"; tail -20 "$LOGS/model.log"; exit 1; }
    sleep 1
  done
  port_busy "$MODEL_PORT" || die "โมเดลไม่ขึ้นภายใน 180 วิ — ดู $LOGS/model.log"
  echo ">> โมเดลพร้อม → http://localhost:$MODEL_PORT/generate"
fi

# ---------- 2) frontend ----------
echo ">> เริ่ม frontend..."
spawn "$LOGS/web.log" npm run dev -- --port "$WEB_PORT" --strictPort
WEB_PID=$SPAWNED

for _ in $(seq 1 60); do
  port_busy "$WEB_PORT" && break
  kill -0 "$WEB_PID" 2>/dev/null || { echo "!! vite ตาย — 20 บรรทัดท้ายของ log:"; tail -20 "$LOGS/web.log"; exit 1; }
  sleep 1
done
port_busy "$WEB_PORT" || die "vite ไม่ขึ้นภายใน 60 วิ — ดู $LOGS/web.log"

echo ""
echo "=================================================="
echo "  เปิดใช้งานได้เลย → http://localhost:$WEB_PORT"
if [[ $MOCK -eq 1 ]]; then
  echo "  AI: mock (offline)"
else
  echo "  AI: fine-tuned → :$MODEL_PORT"
fi
echo "  log: flow-forge/logs/   |   Ctrl+C เพื่อปิดทั้งหมด"
echo "=================================================="
echo ""

# ---------- สตรีม log ทั้งสองฝั่งพร้อม prefix ----------
# ห่อ pipeline ด้วย setsid bash -c เพราะ $! ของ pipeline คือ pid ของ sed ตัวท้าย
# ฆ่า sed เฉยๆ จะเหลือ tail ค้าง — ฆ่าทั้งกลุ่มจบทีเดียว
[[ $MOCK -eq 0 ]] && spawn_tty bash -c "tail -n 0 -f '$LOGS/model.log' | sed -u 's/^/[model] /'"
spawn_tty bash -c "tail -n 0 -f '$LOGS/web.log' | sed -u 's/^/[web]   /'"

# รอจนกว่าตัวใดตัวหนึ่งจะตาย แล้วค่อยปิดทั้งหมด (ผ่าน trap EXIT)
while kill -0 "$WEB_PID" 2>/dev/null; do
  if [[ $MOCK -eq 0 ]] && ! kill -0 "$MODEL_PID" 2>/dev/null; then
    echo "!! โมเดลหยุดทำงาน — ดู logs/model.log"
    break
  fi
  sleep 2
done
