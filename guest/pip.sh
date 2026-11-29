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
# Byte-compile what came in afterwards, in the background: compiling is most of an
# install's time here, and a program that imports the package first does it itself.
if [ "$cmd" = install ] && [ $status = 0 ]; then
	site=$(python3 -c 'import site; print(site.getusersitepackages())')
	setsid -f nice python3 -m compileall -q -j 0 "$site" > /dev/null 2>&1 < /dev/null
fi
exit $status
