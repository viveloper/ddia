const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'database.txt');

// 🧠 메모리 내의 해시 인덱스 (Key -> { offset, length })
// 키와 데이터의 위치(Offset)만 저장하므로 메모리를 적게 차지
const memoryIndex = new Map();

// [초기화] 서버가 뜰 때 파일을 한 번 훑어서 인덱스를 메모리에 구축
function init() {
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, '');
    return;
  }

  const content = fs.readFileSync(DB_PATH, 'utf-8'); // 실무에선 스트림으로 읽어야 함
  let currentOffset = 0;

  // 파일을 줄 단위로 분석하여 인덱스 구축
  content.split('\n').forEach((line) => {
    if (!line) return; // 빈 줄 무시

    // CSV 파싱 (단순화)
    const commaIndex = line.indexOf(',');
    const key = line.substring(0, commaIndex);

    // 줄바꿈 문자(\n) 1byte를 포함한 길이 계산 (UTF-8 기준 한글 처리는 복잡하므로 여기선 영문/숫자 기준 단순화)
    const lineLength = Buffer.byteLength(line) + 1;

    // 인덱스 맵 업데이트: "이 키는 currentOffset 위치에서 lineLength만큼 읽으면 됨"
    memoryIndex.set(key, { offset: currentOffset, length: lineLength });

    currentOffset += lineLength;
  });

  console.log('--- Index Built! Ready ---');
}

// [쓰기] 파일 끝에 추가하고, 메모리 인덱스도 업데이트 (O(1))
function db_set(key, value) {
  const record = `${key},${value}\n`;
  const recordLength = Buffer.byteLength(record);

  // 현재 파일의 끝 위치(Offset) 알아내기
  const stats = fs.statSync(DB_PATH);
  const offset = stats.size;

  // 1. 디스크에 쓰기 (Append)
  fs.appendFileSync(DB_PATH, record);

  // 2. 메모리 인덱스 업데이트
  memoryIndex.set(key, { offset: offset, length: recordLength });

  console.log(`[Write] ${key} saved at offset ${offset}`);
}

// [읽기] 메모리 맵을 보고 디스크의 정확한 위치로 점프 (O(1))
function db_get(key) {
  // 1. 메모리에서 위치 찾기
  const indexInfo = memoryIndex.get(key);
  if (!indexInfo) return null; // 데이터 없음

  // 2. 디스크의 해당 위치로 바로 점프 (Seeking)
  const fd = fs.openSync(DB_PATH, 'r'); // 파일 열기
  const buffer = Buffer.alloc(indexInfo.length);

  // readSync(fd, buffer, offset, length, position)
  // position(indexInfo.offset) 위치에서 정확히 길이만큼만 읽음 -> 파일 전체를 읽지 않음
  fs.readSync(fd, buffer, 0, indexInfo.length - 1, indexInfo.offset); // -1은 \n 제외
  fs.closeSync(fd);

  // 파싱 (key,value)
  const record = buffer.toString();
  const [_, value] = record.split(','); // key는 이미 아니까 value만 추출
  return value;
}

// --- 실행 테스트 ---
init(); // 1. 부팅 시 인덱스 로드

console.log('\n--- Writing Data ---');
db_set('user:42', 'Musk');
db_set('user:55', 'Gates');
db_set('user:42', 'Musk_Updated'); // 업데이트 (새로운 위치가 인덱스에 덮어씌워짐)

console.log('\n--- Reading Data (with Index) ---');
// 파일 전체를 뒤지지 않고, 핀셋으로 집어내듯 가져옴
console.log(`user:42 -> ${db_get('user:42')}`);
console.log(`user:55 -> ${db_get('user:55')}`);
