Fake camera feeds for the live-camera tests (not committed, they are large):

    # today's check-in QR for moviykol -> qr.y4m ; a venue scene -> scene.y4m
    # generate qr.png with the app's own qrText('moviykol'), then:
    ffmpeg -loop 1 -t 3 -i qr.png -vf "scale=360:360:flags=neighbor,pad=640:480:(ow-iw)/2:(oh-ih)/2:color=white,format=yuv420p" -r 10 qr.y4m
    ffmpeg -loop 1 -t 3 -i ../../app/img/3b.jpg -vf "scale=640:480:force_original_aspect_ratio=increase,crop=640:480,format=yuv420p" -r 10 scene.y4m
