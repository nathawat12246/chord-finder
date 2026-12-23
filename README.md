# ฟังเพลงจับคอร์ด

**เปิดเว็บแอป:** https://nathawat12246.github.io/chord-finder/

เว็บแอปมือถือ: ฟังเสียงกีตาร์จากไมค์หรือคลิป → แกะคอร์ด → สรุปทางคอร์ด → แสดงรูปจับกีตาร์
ทำงานในเบราว์เซอร์ทั้งหมด ไม่มีเซิร์ฟเวอร์

## เปิดใช้
    python3 -m http.server 8000     # แล้วเปิด http://localhost:8000
ไมค์ใช้ได้เฉพาะ localhost หรือเว็บที่เป็น HTTPS ถ้าจะเปิดจากมือถือให้วางไฟล์บนโฮสต์ HTTPS

## ไฟล์
- `btc.js` รันโมเดล BTC (CQT + transformer) ด้วย WebAssembly SIMD, `model.js` น้ำหนักโมเดลแบบ int8 (ราว 4 MB)
- `engine.js` จัดผลของโมเดลลงจังหวะ หาคีย์ และโหมดฟังสด, `worker.js` รันในเธรดแยก
- `guitar.js` ตารางรูปจับและนิ้ว
- `sheet.js` วาดใบทางคอร์ดเป็น PDF หรือรูปภาพสำหรับ Export
- `demo.js` เพลงตัวอย่างและเสียงดีดคอร์ด
- `app.js`, `index.html`, `style.css` หน้าจอ
- `test/` รันด้วย `node --test test/*.test.js`

## เครดิต
โมเดลจาก https://github.com/jayg996/BTC-ISMIR19 (MIT, Copyright 2019 Jonggwon Park) ข้อความสัญญาอนุญาตเต็มอยู่ต้นไฟล์ `model.js`
