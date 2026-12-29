# сборка + черновые рендеры двумя параллельными процессами: go.sh "виды1" "виды2" масштаб сэмплы
B=/c/gamesoriginal/steamapps/common/Blender/blender.exe; F="Error|Traceback|line |без эффекта|сохранено"
"$B" -b --factory-startup --python-exit-code 1 -P scripts/build_e38.py 2>&1 | grep -E "$F" | grep -v Deprec
r(){ [ -n "$1" ] && "$B" -b BMW_E38_FLY464.blend --python-exit-code 1 -P scripts/render.py -- $1 $2 $3 2>&1 | grep -E "Error|Traceback"; }
r "$1" $3 $4 & r "$2" $3 $4 & wait
"$B" -b --factory-startup -P scripts/compare.py 2>&1 | grep -E "Error|Traceback"; echo ok
