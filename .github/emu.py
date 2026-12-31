import subprocess, time, re, os
os.makedirs('shots', exist_ok=True)
def sh(c): return subprocess.run('adb '+c, shell=True, capture_output=True, text=True).stdout
def shot(n): subprocess.run(f'adb exec-out screencap -p > shots/{n}.png', shell=True)
def dump():
    sh('shell uiautomator dump /sdcard/u.xml'); return sh('shell cat /sdcard/u.xml')
def tap(t):
    x=dump()
    for m in re.finditer(r'<node [^>]*>', x):
        n=m.group(0)
        if re.search(r'(text|content-desc)="[^"]*'+re.escape(t), n):
            a,b,c,d=map(int,re.search(r'bounds="\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]"',n).groups())
            if d>b>0:
                sh(f'shell input tap {(a+c)//2} {(b+d)//2}'); time.sleep(3); print('tapped',t); return True
    print('NOT FOUND',t); return False
P='io.github.trunghieu142.hoctracnghiem'
def front(): return P in sh('shell dumpsys activity activities | grep -i topResumed')
print(sh('install t.apk'))
sh('logcat -c'); sh(f'shell am start -n {P}/.MainActivity'); time.sleep(1); shot('0-splash'); time.sleep(14)
shot('1-home')
tap('Bắt đầu học'); shot('2-study')
sh('shell input keyevent 4'); time.sleep(3); shot('3-back'); print('front after back', front())
tap('Cài đặt'); shot('4-settings')
for _ in range(3): sh('shell input swipe 500 1700 500 600 300'); time.sleep(1)
if not tap('Xuất toàn bộ'):
    sh('shell input swipe 500 600 500 1100 300'); time.sleep(2); tap('Xuất toàn bộ')
shot('5-export'); print(sh('shell ls -lR /sdcard/Documents'))
tap('OK'); shot('6-share')
sh('shell input keyevent 4'); time.sleep(2)
sh('shell input keyevent 4'); time.sleep(2); shot('7-home'); print('front', front())
sh('shell input keyevent 4'); time.sleep(2); print('front at home+back (want False)', front())
sh('shell svc wifi disable'); sh('shell svc data disable'); sh(f'shell am force-stop {P}'); sh('shell cmd uimode night yes'); time.sleep(2)
sh(f'shell am start -n {P}/.MainActivity'); time.sleep(8); shot('8-offline-dark')
open('shots/log.txt','w').write(sh('logcat -d -s Capacitor Capacitor/Console AndroidRuntime:E chromium'))
