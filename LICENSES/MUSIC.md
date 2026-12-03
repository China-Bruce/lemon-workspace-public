# 办公室背景音乐的来源与授权 / Office music: sources and licences

办公室右下角 ♪ 面板里的曲目全部来自 Wikimedia Commons，**作品本身和这份录音都是 CC0 1.0（公有领域贡献）**：
可以商用、可以修改、不需要署名。我们仍然在这里和面板的「音乐来源」里列出作者和来源，以示感谢。
逐个核对过文件页上的授权模板（{{cc-zero}} / {{cc0}}，来自 Free Music Archive 的还带有 Commons 的 License review）；
没有使用 CC BY / BY-SA / NC、YouTube、Pixabay 或授权不清楚的来源。

All tracks in the ♪ panel come from Wikimedia Commons. **Both the composition and the recording are CC0 1.0**
(free for commercial use, modification allowed, no attribution required). We credit them here and in the panel's
"Music sources" anyway. Each file page's licence template was checked by hand; nothing CC BY / BY-SA / NC,
YouTube, Pixabay or of unclear licence is used.

处理：去掉首尾静音、统一响度到 -20 LUFS（线性增益，不压缩动态），转成 Opus 64k（WebM）和 AAC-LC 64k（M4A）。
Processing: leading/trailing silence trimmed, loudness normalised to -20 LUFS (linear gain), encoded to Opus 64k (WebM) and AAC-LC 64k (M4A).
重新生成 / Regenerate: `node scripts/music.mjs`

| # | 曲目 Title | 类型 Kind | 作者 Author | 时长 Length | 授权 Licence | 来源 Source |
|---|---|---|---|---|---|---|
| 1 | 巴赫：C 大调前奏曲 BWV 846 | 钢琴 Piano | J. S. Bach（作曲）· Kimiko Ishizaka（演奏，Open Well-Tempered Clavier） | 2:42 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | <https://commons.wikimedia.org/wiki/File:Kimiko_Ishizaka_-_Bach_-_Well-Tempered_Clavier,_Book_1_-_01_Prelude_No._1_in_C_major,_BWV_846.ogg> |
| 2 | 巴赫：哥德堡变奏曲 · 咏叹调 | 钢琴 Piano | J. S. Bach（作曲）· Kimiko Ishizaka（演奏，The Open Goldberg Variations） | 4:58 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | <https://commons.wikimedia.org/wiki/File:Kimiko_Ishizaka_-_01_-_Aria.ogg> |
| 3 | 萨蒂：第一号吉姆诺佩迪 | 钢琴 Piano | Erik Satie（作曲）· Teknopazzo（演奏） | 3:24 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | <https://commons.wikimedia.org/wiki/File:Gymnopedie_No._1..ogg> |
| 4 | 萨蒂：第一号格诺西安舞曲 | 钢琴 Piano | Erik Satie（作曲）· Jaan Patterson（演奏） | 4:14 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | <https://commons.wikimedia.org/wiki/File:Jaan_Patterson_-_05_-_Gnossiennes_No1_ric_Alfred_Leslie_Satie.ogg> |
| 5 | 肖邦：降 E 大调夜曲 Op.9 No.2 | 钢琴 Piano | Frédéric Chopin（作曲）· Peter Johnston（演奏，Musopen） | 4:19 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | <https://commons.wikimedia.org/wiki/File:Chopin_Nocturne_No._2_in_E_Flat_Major,_Op._9.ogg> |
| 6 | 肖邦：e 小调夜曲 Op.72 No.1 | 钢琴 Piano | Frédéric Chopin（作曲）· Luke Faulkner（演奏，Musopen） | 4:29 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | <https://commons.wikimedia.org/wiki/File:Chopin_-_Nocturne_Op._posth._72_no._1.ogg> |
| 7 | Softly（轻声） | Lo-fi | Loyalty Freak Music（专辑 MELODIES WITH A BEAT） | 4:22 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | <https://commons.wikimedia.org/wiki/File:Loyalty_Freak_Music_-_06_-_Softly.ogg> |
| 8 | Work（工作） | Lo-fi | Loyalty Freak Music（专辑 MELODIES WITH A BEAT） | 2:25 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | <https://commons.wikimedia.org/wiki/File:Loyalty_Freak_Music_-_13_-_Work.ogg> |
| 9 | Lofi Music 001 | Lo-fi | Luisalvaz | 2:46 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | <https://commons.wikimedia.org/wiki/File:Lofi_music_001.wav> |
| 10 | Delicate（轻柔） | 氛围 Ambient | Monplaisir（专辑 Loops） | 2:30 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | <https://commons.wikimedia.org/wiki/File:Monplaisir_-_07_-_Delicate.ogg> |
| 11 | 氛围键盘（Yamaha CK61） | 氛围 Ambient | Wilfredo Rafael Rodriguez Hernandez | 3:16 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | <https://commons.wikimedia.org/wiki/File:Ambient_music_test,_Yamaha_CK61.flac> |

合计 / Total: 11 首 tracks, 39.4 min, 39.3 MB（两种格式合计 / both formats）。
每位收听者 / per listener: Opus 实测平均约 73 kbps ≈ 33 MB/小时 hour，AAC 66 kbps ≈ 30 MB/小时 hour（循环播放时浏览器从缓存读，不会重复下载 / loops are served from the browser cache）。
