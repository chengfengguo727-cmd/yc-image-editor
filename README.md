# YC Image Editor

Windows 桌面圖片編輯／標註工具。像小畫家一樣好上手，但標註工具組以 **Snipaste** 為藍本做得更完整：
矩形、橢圓、直線、箭頭、畫筆、螢光筆、文字、序號標記、馬賽克、模糊、橡皮擦、裁切、取色器。

提供 **免安裝（portable / zip）** 與 **安裝版（NSIS）** 兩種發佈形式。
Electron + electron-vite + React + TypeScript，介面為繁體中文。

---

## 特色

**標註是向量物件，不是直接燒進像素**
畫完之後還能用「選取」工具點選、搬移、改顏色／線寬／透明度、調整層級或刪除。
只有在存檔、複製到剪貼簿、釘圖時才會壓平成圖片。這是跟小畫家最大的差別。

**完整的 Snipaste 風格工具列**

| 工具        | 快速鍵 | 說明                                                             |
| ----------- | ------ | ---------------------------------------------------------------- |
| 選取 / 移動 | `V`    | 點選、搬移、八向縮放；拖曳空白處平移畫面                         |
| 矩形        | `R`    | 可填色、虛線、圓角                                               |
| 橢圓        | `O`    | 可填色、虛線                                                     |
| 直線        | `L`    | 可虛線、兩端箭頭                                                 |
| 箭頭        | `A`    | 實心錐形箭頭（Snipaste 樣式）或線條箭頭                          |
| 向上箭頭    | `U`    | TradingView 式的粗箭頭標記，點一下就放，箭尖落在游標處           |
| 向下箭頭    | `D`    | 同上，選項列可切上／下／左／右四個方向                           |
| 畫筆        | `P`    | 二次曲線平滑的手繪線                                             |
| 螢光筆      | `H`    | 半透明粗線，底下的圖看得到                                       |
| 文字        | `T`    | 就地編輯，輸入框上方有把手可拖著搬位置；可粗體／斜體／底色／字型 |
| 序號標記    | `N`    | 自動遞增的圓形數字標記                                           |
| 馬賽克      | `M`    | 框選或塗抹，顆粒大小可調                                         |
| 模糊        | `B`    | 框選或塗抹，強度可調                                             |
| 橡皮擦      | `E`    | 擦掉標註（不會傷到原圖）                                         |
| 裁切        | `C`    | 三分格輔助線，拖曳調整後 Enter 套用                              |
| 取色器      | `I`    | 從畫面取色成為目前顏色                                           |

**影像操作**：旋轉 90°、水平／垂直翻轉、調整大小（可鎖長寬比）、裁切。
旋轉、翻轉、縮放時既有標註會跟著一起轉換，不會錯位——箭頭標記連指向也會跟著轉。

**顏色選擇器**：TradingView 式的色盤——一列灰階、10 個色相 × 6 階明度的矩陣，
滑鼠移到某個色相時整欄會亮起來，方便挑同色系的深淺。另外有最近用過的自訂色、
系統調色盤（自訂顏色…），以及就地調整的不透明度。
線條顏色與填色各有獨立的濃度，所以可以畫「實線外框 + 半透明色塊」。

**桌面整合（只有桌面版有）**

- `Ctrl+Alt+X` 全域快速鍵：螢幕區域截圖（多螢幕都支援），截完直接進編輯器
- `Ctrl+Alt+V` 全域快速鍵：把剪貼簿的圖貼成「釘圖」
- `Ctrl+Shift+A`：在編輯器視窗內截圖（全域鍵被別的程式佔走時的備援）
- `F4`：把目前編輯中的圖釘在螢幕上（always-on-top，滾輪縮放、Shift+滾輪調透明度、右鍵選單、Esc 關閉）
- 系統匣常駐，關掉主視窗仍可用快速鍵截圖；有未存檔的編輯時，真的要離開會先問一次
- 支援拖放圖片進視窗、從命令列／「開啟檔案」傳入路徑

> 全域快速鍵刻意**避開 Snipaste 預設的 F1 / F3**：如果那兩個鍵已被其他程式佔用，
> Electron 的 `globalShortcut.register()` 只會回傳 false、不會丟錯，於是快速鍵默默失效。
> 設定視窗可以自己改組合鍵，而且會直接顯示「這組被別的程式佔用」。

**滑鼠滾輪**：選到上／下箭頭標記時，滾輪直接改箭頭大小（調過的尺寸會被記住，
下次點一下就是那個大小，關掉程式也還記得）。其他工具預設是縮放畫面，設定裡可以改成「調整線寬／字級」。不管選哪個，
`Ctrl`+滾輪一定是縮放、`Alt`+滾輪一定是調大小、`Shift`+滾輪水平捲動。
調整的對象跟著目前工具或選取的標註走：文字改字級、馬賽克改顆粒、模糊改強度，其餘改線寬。
連續滾動只會累積成**一個**復原步驟（滑桿拖曳也一樣）。

**其他**：復原／重做（60 步）、剪貼簿進出、最近開啟清單、PNG / JPG / WebP 輸出、
設定視窗（快速鍵／滾輪行為／截圖行為／JPG 品質）、深色介面、繁體中文。

---

## 開發

```bash
npm install
npm run dev
```

其他指令：

| 指令                | 用途                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------ |
| `npm run dev`       | Electron 開發模式（含 HMR）                                                                            |
| `npm run dev:web`   | 只在瀏覽器跑 UI（<http://localhost:5199>），方便快速驗證畫布引擎；截圖／釘圖／覆蓋存檔在這個模式不可用 |
| `npm run typecheck` | 主程序 + 畫面兩邊的型別檢查                                                                            |
| `npm run lint`      | ESLint                                                                                                 |
| `npm run make:icon` | 重新產生 `resources/icon.png` 與 `build/icon.ico`（純 Node，零相依）                                   |

## 打包

```bash
npm run build:win
```

產物在 `dist/`：

| 檔案                                  | 說明                                    |
| ------------------------------------- | --------------------------------------- |
| `yc-image-editor-<版本>-setup.exe`    | NSIS 安裝版，可選安裝路徑、建立桌面捷徑 |
| `yc-image-editor-<版本>-portable.exe` | 免安裝單一執行檔                        |
| `YC Image Editor-<版本>-win.zip`      | 免安裝綠色版，解壓縮就能跑              |
| `win-unpacked/`                       | 解開的程式目錄                          |

只要免安裝版可以用 `npm run build:portable`（跳過 NSIS，快很多）。

> 它常駐系統匣，關掉主視窗只是隱藏；process 還活著就會鎖住 `dist\win-unpacked`，
> electron-builder 會噴 `EBUSY: resource busy or locked`。所有 `build:*` 指令都會先跑
> `scripts/close-running.cjs` 自動把它關掉，不用自己記得。單獨要關可以用 `npm run close:running`。

### 免安裝模式的資料存放

- **portable.exe**：設定檔自動寫在 exe 旁邊的 `data\` 資料夾，不碰 `%APPDATA%`。
- **zip 版**：預設仍寫 `%APPDATA%`。想要完全綠色，在 exe 旁邊手動建一個空的 `data` 資料夾
  （或放一個空檔案 `portable.txt`），程式啟動時就會改用該目錄。
- 解壓到 `Program Files` 這種無寫入權限的位置時會自動退回 `%APPDATA%`，不會啟動失敗。

### 關於檔案關聯

刻意 **沒有** 在 `electron-builder.yml` 宣告 `fileAssociations`：electron-builder 的 NSIS target 會寫入
`HKCU\Software\Classes\.png` 之類的機碼，把系統預設看圖程式搶走。目前的做法是支援命令列參數，
所以 Windows 的「開啟檔案」→選擇此程式、或把圖片拖到 exe 上都能開。真的想要關聯，
在 `electron-builder.yml` 補上 `fileAssociations` 區塊即可。

---

## 架構

```
src/
  main/          Electron 主程序
    index.ts       視窗、系統匣、全域快速鍵、單一實例、argv 開檔
    ipc.ts         檔案對話框 / 讀寫 / 剪貼簿 / 偏好設定
    capture.ts     多螢幕區域截圖（每個螢幕一個 overlay 視窗）
    pin.ts         釘圖視窗
    paths.ts       免安裝模式的路徑改寫
    preferences.ts JSON 偏好設定
  preload/       contextBridge API
  shared/        主程序與畫面共用的型別
  renderer/
    src/
      editor/      畫布引擎（與 React 無關的純邏輯）
        types.ts     形狀資料模型
        geometry.ts  邊界、命中測試、平移／縮放／旋轉
        render.ts    形狀繪製與壓平
        effects.ts   馬賽克／模糊來源快取
        image.ts     載入、裁切、旋轉、輸出
      components/  Canvas（互動）、Toolbar、OptionsBar、TopBar、StatusBar、Modals
      state/store.ts  zustand：文件、歷史、工具、檢視
      actions.ts   開檔／存檔／剪貼簿／截圖／釘圖
      bridge.ts    window.api 包裝，瀏覽器模式有 fallback
      pin.ts       釘圖視窗（純 DOM）
      capture.ts   截圖 overlay（純 DOM）
```

### 繪製流程

1. `base`：一張 canvas，就是目前的點陣圖（裁切／旋轉／縮放會換成新的 canvas）
2. `shapes`：不可變的向量標註陣列，畫在與 base 同尺寸的離屏 canvas 上，只有內容變動時才重畫
3. 畫面 canvas：依 `view`（縮放、位移）把 base 與標註層各 `drawImage` 一次，再畫選取框／裁切遮罩

馬賽克與模糊會從 base 取樣（不吃其他標註），每個參數值快取一份全圖來源；
模糊來源會先把邊緣像素往外延伸再做 `filter: blur()`，避免邊界變透明。

橡皮擦是畫在標註層上的 `destination-out` 筆劃，所以只擦得掉標註，原圖不受影響。

---

## 授權

MIT — 可自由使用、修改、散布與商用，只要保留著作權聲明。詳見 [LICENSE](LICENSE)。
