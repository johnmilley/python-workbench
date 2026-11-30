#!/bin/sh
# `pip install` and `pip uninstall` through uv, which is about ten times faster
# here than pip (pip's own start-up alone takes seconds in the VM). Packages go
# to ~/.local, where pip --user puts them, and come from PyPI through the page
# (http://pypi.lab, see /etc/pip.conf). Anything uv doesn't take goes to pip.
export UV_INDEX_URL=http://pypi.lab/simple/ UV_LINK_MODE=copy UV_PYTHON=/usr/bin/python3 \
	UV_NO_PROGRESS=1 UV_PYTHON_DOWNLOADS=never
real() { exec python3 -m pip "$@"; }
case "$1" in install|uninstall) ;; *) real "$@" ;; esac
cmd=$1; shift

# Remember which packages were asked for by name (the Packages window lists the rest as what
# they needed). Not for the page's own reinstall after a reload (IDE_NO_RECORD).
REQ="$HOME/.local/share/ide-requested"
record() {
	[ -n "$IDE_NO_RECORD" ] && return
	mkdir -p "$(dirname "$REQ")"; touch "$REQ"
	for a in "$@"; do
		case "$a" in -*) continue ;; esac
		n=$(printf %s "$a" | tr 'A-Z_.' 'a-z--' | sed 's/[<>=!~;\[ ].*//')
		[ -n "$n" ] || continue
		if [ "$cmd" = install ]; then grep -qx "$n" "$REQ" || echo "$n" >> "$REQ"; else sed -i "/^$n\$/d" "$REQ"; fi
	done
}

# Packages PyPI has no build of for this system come from Alpine instead (served by the
# workbench's site at http://apk.lab/), installed for everyone in the VM.
extra() {
	case "$(printf %s "$1" | tr 'A-Z_.' 'a-z--' | sed 's/[<>=!~;\[].*//')" in
		matplotlib) echo py3-matplotlib ;; pygame|pygame-ce) echo py3-pygame ;;
	esac
}
apks=""
rest=""
for a in "$@"; do
	x=$(extra "$a")
	if [ -n "$x" ]; then apks="$apks $x"; else rest="$rest $(printf %s "$a" | sed "s/'/'\\\\''/g; s/^/'/; s/\$/'/")"; fi
done
if [ -n "$apks" ]; then
	if [ "$cmd" = install ]; then
		echo "Installing$apks from Alpine (PyPI has no ready-made build of it for this system)..." >&2
		sudo -n apk add -q --allow-untrusted --repositories-file /dev/null --repository http://apk.lab/ $apks || exit $?
		for p in $apks; do echo " + ${p#py3-} (Alpine)"; done
	else
		sudo -n apk del -q $apks || exit $?
		for p in $apks; do echo " - ${p#py3-} (Alpine)"; done
	fi
	all="$*"
	eval "set -- $rest"
	# Only flags left: nothing more to do.
	only_flags=1; for a in "$@"; do case "$a" in -*) ;; *) only_flags=0 ;; esac; done
	if [ $only_flags = 1 ]; then eval "record $all"; exit 0; fi
fi
args=""
for a in "$@"; do
	case "$a" in
		--user|-y|--yes|--no-cache-dir|--disable-pip-version-check|--break-system-packages|--no-warn-script-location) ;;   # what uv does anyway
		--progress-bar|off|on) ;;
		-q|--quiet|--no-deps|-U|--upgrade|--pre|--force-reinstall|-r|--requirement|-e|--editable) args="$args $(printf %s "$a" | sed "s/'/'\\\\''/g; s/^/'/; s/\$/'/")" ;;
		-*) real "$cmd" "$@" ;;   # an option uv doesn't take: let pip do it
		*) args="$args $(printf %s "$a" | sed "s/'/'\\\\''/g; s/^/'/; s/\$/'/")" ;;
	esac
done
eval "set -- $args"
uv pip "$cmd" --prefix "$HOME/.local" "$@"
status=$?
[ $status = 0 ] && record "$@" $apks
# Byte-compile what came in afterwards, in the background: compiling is most of an
# install's time here, and a program that imports the package first does it itself.
if [ "$cmd" = install ] && [ $status = 0 ]; then
	site=$(python3 -c 'import site; print(site.getusersitepackages())')
	setsid -f nice python3 -m compileall -q -j 0 "$site" > /dev/null 2>&1 < /dev/null
fi
exit $status
