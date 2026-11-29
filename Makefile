.PHONY: publish

# Copies the site to the department server (phdspotlight.di.unipi.it).
# Requires a local rclone SFTP remote named exactly PHDSPOTLIGHT.
# rclone copy never deletes remote files. Filters apply in order: the form
# export (assets/*.csv, with presenters' emails) must never be uploaded.
publish:
	rclone copy -v . PHDSPOTLIGHT:/web \
		--filter '- /assets/*.csv' \
		--filter '+ /index.html' \
		--filter '+ /style.css' \
		--filter '+ /assets/**' \
		--filter '+ /first-edition/**' \
		--filter '- **'
