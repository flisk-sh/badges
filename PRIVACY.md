# Privacy

What a page on badges.flisk.si loads, sends and shows. The site is static: it has no server of its own and is hosted on GitHub Pages.

The pages use the typeface Flisk Sans. The stylesheet comes from flisk.si and the font files from GitHub (raw.githubusercontent.com), so GitHub receives the visitor's IP address when a page loads. The SVG badges load nothing.

## Flisk Learn certification and certificates

The page of a certification or a certificate makes one more request: the status check to learn.flisk.si, sent without cookies, so Learn receives the visitor's IP address and the code. The page sets no cookies, keeps nothing in the browser and has no analytics beyond the Flisk bar that other pages load. A certification is public only because its owner pressed "Make public" in Learn: the page shows the name they typed for it, if there is one, their GitHub login, the dates, the exam version, the pass mark and the code, and never a score. After "Make private" or "Delete my results" the page can stay in this site's static copy for a few hours, sometimes longer, plus caches at GitHub Pages and LinkedIn that Flisk cannot clear; during that time the page itself says "withdrawn" when opened with JavaScript.

A certificate for a finished project is public only for the same reason. Its page shows the name the person typed for the certificate, if there is one, the GitHub login, the date of the check, the name of the repository, the address of the app, the version of the check and the code. It links to the repository on GitHub and to the app; nothing is loaded from the app until the visitor opens it. The person writes the name in Learn, and Flisk does not check it. Without a name the page shows the GitHub login. The owner of the app may see that visit in their own analytics. "Make private" and "Delete my results" in Learn work as for a certification.

A certificate for the labs of a course is public in the same way. In place of a repository and an app, its page shows how many lab steps Flisk Learn checked and how many it did not check. It does not show which steps, or when each one passed.

The page of a certificate for a course test shows the number of questions and the pass mark. It never shows how many answers were right.
