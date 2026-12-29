# NEXUS D24 — 数字调音台界面

一个基于原生 HTML / CSS / JavaScript 的交互式数字调音台（Digital Mixing Console）Web 界面，无需构建工具或依赖，直接打开 `index.html` 即可使用。

## 功能

- **12 路输入通道**：麦克风 / DI / 线路 / 立体声返回，分组配色（鼓组、贝斯、吉他、键盘、人声、FX）
- **每通道控制**：输入增益、声像、80 Hz 高通、静音 / 独奏、电动推子（dB 刻度）、双色电平表与峰值保持、AUX 发送指示
- **详细编辑面板**：
  - 4 段参数均衡（低架 / 两个钟形 / 高架），可拖动 SVG 频响曲线节点，实时显示合成频响与 HPF 斜率
  - 压缩器（阈值 / 压缩比 / 起音 / 释放）与噪声门（阈值 / 衰减量）
  - 4 路 AUX 发送电平
- **主输出区**：主 L/R 电平表、dB 读数、主推子、MONO / MUTE / DIM、FX 返回与监听电平
- **FX 机架**：点击程序名可切换 Hall Reverb / Plate Reverb / Tape Delay，参数可实时调节
- **场景管理**：LIVE / REHEARSAL / BROADCAST / ACOUSTIC 四个预设，支持保存到浏览器本地存储
- **内置测试信号**：基于 Web Audio API，开启后可通过主推子、通道增益、静音 / 独奏真实听到混音变化

## 操作说明

| 操作 | 效果 |
| --- | --- |
| 拖动推子 / 旋钮 | 调整参数 |
| 双击推子 / 旋钮 | 复位到 0 dB 或默认值 |
| 滚轮 | 微调参数 |
| 拖动 EQ 曲线上的圆点 | 同时调整频点与增益 |
| 双击通道名称 | 重命名通道 |
| PANIC | 全部通道与主输出静音 |

## 本地运行

直接用浏览器打开 `index.html`，或启动静态服务器：

```bash
python -m http.server 8080
# 访问 http://localhost:8080
```

## 文件结构

### 数字调音台 NEXUS D24
- `index.html` — 页面结构
- `styles.css` — 深色硬件控制台视觉样式
- `app.js` — 混音状态、交互控件、EQ 曲线、电平表模拟与 Web Audio 引擎

### 图标资产
- `icons/*.svg` — 24 枚精细线性功能图标 + `icons/icons.svg` sprite
- `icons/solid/*.svg`、`icons/duotone/*.svg` — 实心徽章 / 双色仪表两套风格各 8 枚
- `icons/inputs/*.svg` — 18 枚输入信号 / 乐器图标 + `icons/inputs.svg` sprite
- `icons/yamaha/inputs/*.svg`（18 枚）、`icons/yamaha/functions/*.svg`（24 枚）— 雅马哈 CL/QL/DM 单色 2px 风格，附两个 sprite
- `icons/yamaha/png/*.png`（256×256）、`icons/yamaha/png_512/*.png`（512×512）及对应 zip 打包
- `icons-preview.html`、`icons-compare.html`、`icons-inputs.html`、`icons-yamaha.html`、`yamaha-icons-42.png` — 各套图标预览与对比页

### 效果器 + MP3 播放器界面
- `fx-mp3-lcd.html` — 低成本段码屏方案：真 7 段数码管、固定图标段、蓝牙配对与 A2DP/APTX/AAC/SBC 编码段码、4 段效果参数、三种背光
- `fx-mp3-bt-tft.html` — 蓝牙 + TFT 彩屏备选方案：实时频谱、彩色 EQ 曲线、蓝牙配对浮层
