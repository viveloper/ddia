const fs = require('fs');
const path = require('path');
const DB_PATH = path.join(__dirname, 'database.txt');

// 1. db_set: 키와 값을 콤마로 구분하여 파일 끝에 추가 (Append-only Log)
function db_set(key, value) {
  const record = `${key},${value}\n`;
  fs.appendFileSync(DB_PATH, record);
  console.log(`[Write] ${key} = ${value}`);
}

// 테스트
// db_set('user:1', 'Alice');
// db_set('user:2', 'Bob');
// db_set('user:1', 'Alice_Updated'); // 덮어쓰기가 아니라 "추가"

// 2. db_get: 파일을 읽어서 뒤에서부터 탐색 (가장 최신 값 찾기)
function db_get(key) {
  try {
    const data = fs.readFileSync(DB_PATH, 'utf-8');
    const lines = data.trim().split('\n');

    // 최신 값이 뒤에 있으므로 역순으로 순회
    for (let i = lines.length - 1; i >= 0; i--) {
      const [recordKey, recordValue] = lines[i].split(',');
      if (recordKey === key) {
        return recordValue;
      }
    }
    return null; // 못 찾음
  } catch (e) {
    return null; // 파일이 없거나 에러
  }
}

// 테스트
// console.log(`[Read] user:1 -> ${db_get('user:1')}`); // Alice_Updated가 나와야 함
// console.log(`[Read] user:2 -> ${db_get('user:2')}`);

// 3. compact: 중복 제거 및 파일 크기 최적화
function compact() {
  console.log('--- Compaction Start ---');
  if (!fs.existsSync(DB_PATH)) return;

  const data = fs.readFileSync(DB_PATH, 'utf-8');
  const lines = data.trim().split('\n');
  const memoryMap = new Map();

  // 순서대로 읽으면서 Map에 덮어씀 (결국 Map에는 최신 값만 남음)
  lines.forEach((line) => {
    const [key, value] = line.split(',');
    if (key && value) {
      memoryMap.set(key, value);
    }
  });

  // 새로운 파일 내용 생성
  let newContent = '';
  memoryMap.forEach((value, key) => {
    newContent += `${key},${value}\n`;
  });

  // 파일 교체 (Atomic하게 처리하는 것이 좋으나 여기선 단순화)
  fs.writeFileSync(DB_PATH, newContent);
  console.log('--- Compaction Done ---');
}

// 테스트 시나리오
// 1. user:1 값을 1000번 업데이트
// 2. 파일 용량 확인
// 3. compact() 실행
// 4. 다시 파일 용량 확인 -> 획기적으로 줄어듦

// 테스트
compact();
