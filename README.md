# Morpheus รายรับค่าเรียน (MP8 financial accounting)

แอปออกบิลค่าเรียน ใบเสร็จ และคำนวณยอดยกมา (เครดิต/ยอดค้าง) มี 2 แบบจากโค้ดชุดเดียวกัน
- **เว็บไซต์ (Vercel + Firebase)**: `dist/index.html` เข้าสู่ระบบด้วย Google เปิดได้เฉพาะบัญชีที่เจ้าของเพิ่มไว้
- **แอปเดิมบน claude.ai**: `claude/index.html` (https://claude.ai/artifact/7f3BwUQ3WKiwwLQwbidPB5) ใช้ฐานข้อมูลของ claude.ai มีปุ่มย้ายข้อมูลไปเว็บไซต์

## ข้อมูลอยู่ที่ไหน
- repo นี้ **ไม่มีข้อมูลนักเรียน บิล หรือการชำระเงิน** ข้อมูลอยู่ใน Firestore (เว็บไซต์) หรือฐานข้อมูลของ claude.ai (แอปเดิม)
- repo เป็นสาธารณะ ห้ามใส่ไฟล์สำรองข้อมูล (`MP-backup-*.json`), CSV หรือ Excel จากตารางเรียน (`.gitignore` กันไว้ให้แล้ว)
- ค่าใน `firebase-config.json` ไม่ใช่รหัสลับ ส่วนที่กันข้อมูลคือ `firestore.rules`

## ตั้งค่าเว็บไซต์ครั้งแรก
1. **Firebase**: ไปที่ https://console.firebase.google.com แล้วสร้าง project
   - เปิด Authentication › Sign-in method › **Google**
   - สร้าง Firestore Database (Standard edition, `asia-southeast1`, production mode)
   - ไปที่ Project settings › Your apps › Web แล้วคัดลอก firebaseConfig มาใส่ใน `firebase-config.json` จากนั้นรัน `python3 build.py` แล้ว push
2. **กฎความปลอดภัย**: ไปที่ Firestore Database › Rules วางเนื้อหาของ `firestore.rules` ทั้งไฟล์ แล้วกด **Publish**
3. **เจ้าของ**: ไปที่ Firestore Database › Data กด Start collection
   - Collection ID `access`
   - Document ID = อีเมล Gmail ของเจ้าของ (ตัวพิมพ์เล็กทั้งหมด)
   - Field `role` (string) = `owner`
4. **Vercel**: ไปที่ https://vercel.com/new › Import Git Repository เลือก `nitchanan153/financial.acounting.mp8` แล้วกด Deploy (`vercel.json` ตั้งค่าไว้แล้ว ไม่ต้องแก้อะไร)
5. **โดเมน**: ใน Firebase ไปที่ Authentication › Settings › Authorized domains › Add domain แล้วใส่โดเมนที่ Vercel ให้ (เช่น `xxx.vercel.app`)
6. **อ่านสลิปด้วย Claude (ไม่บังคับ)**: ใน Vercel ไปที่ Project › Settings › Environment Variables เพิ่ม `ANTHROPIC_API_KEY` (สร้าง key ที่ https://console.anthropic.com) แล้ว Redeploy
   - คิดเงินตามการใช้งานของ Claude API ไม่ใส่ก็ได้ แต่ต้องกรอกยอดจากสลิปเอง
   - เปลี่ยนรุ่นโมเดลได้ด้วยตัวแปร `ANTHROPIC_MODEL` (ค่าเริ่มต้น `claude-sonnet-5-5`)
7. **ย้ายข้อมูล**:
   - ในแอปเดิมบน claude.ai ไปที่ ข้อมูลหลัก › ย้ายไปเว็บไซต์ › **ดาวน์โหลดข้อมูลทั้งหมด**
   - ในเว็บไซต์ เข้าสู่ระบบด้วยบัญชีเจ้าของ ไปที่ ข้อมูลหลัก › นำเข้าจาก claude.ai แล้วเลือกไฟล์ ตรวจจำนวน แล้วกดนำเข้า
8. **ผู้ใช้อื่น**: ไปที่ ข้อมูลหลัก › ผู้ใช้งาน แล้วเพิ่มอีเมล Gmail พร้อมสิทธิ์ "แก้ไขได้" หรือ "ดูอย่างเดียว"

## โครงสร้าง
| ไฟล์ | หน้าที่ |
|---|---|
| `src/core.js` | ข้อมูลกลาง การเชื่อมฐานข้อมูล ราคาตาม Qualification บัญชียอดยกมา (ledger) ผู้แก้ล่าสุด |
| `src/views.js` | หน้าจอหลัก: ภาพรวม บิลรายเดือน คลาส & เครดิต รับเงิน ข้อมูลหลัก |
| `src/editors.js` | หน้าต่างแก้บิล นักเรียน ครู บัญชี ราคาค่าเรียน และการบันทึก |
| `src/docs.js` | ใบแจ้งหนี้ / ใบเสร็จ (PDF, PNG, ข้อความ LINE) |
| `src/import.js` | นำเข้าชีตเดิม (Table_1.xlsx) และการจับคู่ชื่อวิชา |
| `src/slips.js` | อ่านสลิปโอนเงินและบันทึกการชำระ |
| `src/planner.js` | นำเข้าตารางเรียน (CSV/Excel) รายชื่อนักเรียน รายชื่อครู |
| `src/move.js` | ย้ายข้อมูล claude.ai → เว็บไซต์ และหน้าผู้ใช้งาน |
| `src/cloud.js` | เฉพาะเว็บไซต์: เข้าสู่ระบบ Google, Firestore, รูปสลิป, เรียก `/api/read-slip` |
| `src/style.css`, `src/logo.png` | หน้าตาและโลโก้ |
| `api/read-slip.js` | Vercel function: ตรวจว่าผู้เรียกเป็นผู้แก้ไข แล้วให้ Claude อ่านสลิป |
| `firestore.rules` | ใครอ่าน/เขียนอะไรได้ (วางใน Firebase console) |
| `build.py` | รวมทุกไฟล์เป็น `dist/index.html` (เว็บไซต์) และ `claude/index.html` (claude.ai) และเขียน `api/_config.js` |

## แก้โค้ดแล้ว
```
python3 build.py
git add -A && git commit -m "..." && git push
```
Vercel จะ deploy เองทุกครั้งที่ push เข้า `main` (ใช้ `dist/` ที่ commit ไว้ จึงต้องรัน build ก่อน commit)

## โควตาฟรีของ Firebase
แพ็กเกจฟรี (Spark) อ่านข้อมูลได้วันละ 50,000 ครั้ง แอปเก็บสำเนาข้อมูลไว้ในเบราว์เซอร์ เปิดซ้ำจึงอ่านเฉพาะส่วนที่เปลี่ยน ถ้าวันไหนเกินโควตา แอปจะอ่าน/บันทึกไม่ได้จนถึงวันถัดไป ทางแก้คือเปลี่ยนเป็นแพ็กเกจ Blaze (จ่ายตามใช้ ปริมาณระดับนี้ไม่กี่บาทต่อเดือน)
