#!/bin/sh
# The IDE's desktop: wland's relay, which shows the guest's windows in the page
# (it connects over vsock). X11 programs (tkinter, Python's own turtle) reach it
# through xwayland-satellite on DISPLAY=:0, started when the first one connects.
# --lodpi: Tk doesn't scale itself, so show its windows at scale 1.
export XDG_RUNTIME_DIR=/tmp/xdg-$(id -u)
mkdir -p "$XDG_RUNTIME_DIR" && chmod 700 "$XDG_RUNTIME_DIR"
rm -f "$XDG_RUNTIME_DIR"/wayland-* /tmp/.X0-lock /tmp/.X11-unix/X0
exec wlandr --link vsock:2:"${IDE_WL_PORT:-7000}" --buffers kwshm --display wayland-0 \
	--xwayland /usr/bin/xwayland-satellite --xwayland-display 0 --lodpi
