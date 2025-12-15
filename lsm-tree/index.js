const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');

// 데이터 폴더 생성 (없으면)
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR);
}

// ==========================================
// 1. MemTable (메모리 버퍼)
// ==========================================
// - 역할: 데이터를 임시 저장하고 '정렬' 상태를 유지함
// - 실제 DB에선 Red-Black Tree 등을 쓰지만, 여기선 JS 객체+정렬로 흉내
let memTable = {};
const MEMTABLE_THRESHOLD = 5; // 데이터가 5개 쌓이면 디스크로 내림 (Flush)

// ==========================================
// 2. 쓰기 (Write Path)
// ==========================================
function db_set(key, value) {
  // 1. 일단 메모리에 씀 (엄청 빠름)
  // (실제로는 WAL(Write-Ahead Log)에 기록)
  memTable[key] = value;
  console.log(`[MemTable] Inserted: ${key}`);

  // 2. 메모리가 꽉 찼는지 확인
  if (Object.keys(memTable).length >= MEMTABLE_THRESHOLD) {
    flush(); // 디스크로 쏟아내기
  }
}

// ==========================================
// 3. 플러시 (Flush: Memory -> Disk)
// ==========================================
function flush() {
  console.log('--- 🌊 FLUSHING TO DISK 🌊 ---');

  // 1. 키를 기준으로 정렬 (Sort) - LSM-Tree의 핵심
  // 메모리에서 정렬하는 건 비용이 저렴.(실제로는 memTable은 정렬 자료구조를 사용하여 db_set 시점에 정렬되는 것이 바람직함)
  const sortedKeys = Object.keys(memTable).sort();

  if (sortedKeys.length === 0) return;

  // 2. 파일 이름 생성 (타임스탬프 이용해 유니크하게)
  const timestamp = Date.now();
  const filename = path.join(DATA_DIR, `sstable_${timestamp}.txt`);

  // 3. 정렬된 데이터를 파일로 기록 (SSTable 생성)
  // (실제로는 Sparse Index, Bloom Filter, Key Range도 SStable에 포함되어야 하지만 생략)
  let fileContent = '';
  sortedKeys.forEach((key) => {
    fileContent += `${key},${memTable[key]}\n`;
  });

  fs.writeFileSync(filename, fileContent);

  console.log(`[SSTable] Created: ${path.basename(filename)}`);

  // 4. MemTable 비우기 (새로운 쓰기를 받을 준비)
  memTable = {};
}

// ==========================================
// 4. 읽기 (Read Path)
// ==========================================
function db_get(key) {
  // 1순위: MemTable 확인 (가장 최신 데이터)
  if (memTable[key]) {
    console.log(`[Cache Hit] Found in MemTable: ${key}`);
    return memTable[key];
  }

  // 2순위: SSTable 파일들 확인
  // (실제론 최신 파일부터 거꾸로 찾아야 함. 여기선 단순화해서 폴더 조회)
  const files = fs.readdirSync(DATA_DIR).sort().reverse(); // 최신 파일이 먼저 오도록 역정렬

  // 간단한 개념 구현을 위해 모든 파일 접근(실제로는 메모리 상의 Bloom Filter, Key Range를 사용하여 파일 스킵)
  for (const file of files) {
    const content = fs.readFileSync(path.join(DATA_DIR, file), 'utf-8');
    const lines = content.trim().split('\n');

    // 파일 내부를 이진 탐색(Binary Search)할 수 있지만, 여기선 단순 순회
    // (실제로는 Sparse Index를 통한 접근)
    for (const line of lines) {
      const [recordKey, recordValue] = line.split(',');
      if (recordKey === key) {
        console.log(`[Disk Read] Found in SSTable(${file}): ${key}`);
        return recordValue;
      }
    }
  }

  return null; // 없음
}

// ==========================================
// 🧪 실험 실행
// ==========================================

// 시나리오: 데이터를 마구 입력.
console.log('--- Data Input Start ---');
db_set('user:100', 'Alice');
db_set('user:300', 'Charlie');
db_set('user:200', 'Bob'); // 순서가 섞여서 들어옴.
db_set('user:500', 'Eve');
db_set('user:400', 'Dave');
// 여기까지 5개 -> Flush 발생 예상

db_set('user:600', 'Frank'); // 새로운 MemTable에 들어감

console.log('\n--- Read Test ---');
console.log(`Result: ${db_get('user:200')}`); // SSTable(디스크)에서 찾아야 함
console.log(`Result: ${db_get('user:600')}`); // MemTable(메모리)에서 찾아야 함