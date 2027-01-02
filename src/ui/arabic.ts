/**
 * What the game says, in Arabic as it is spoken on the street in Amman, never the written kind (fusha).
 * The key is the English exactly as the code writes it.
 * {} stands for what changes: {1:} and {2:} put it in another order, {two|few|many} counts a word with it.
 * tests/ui/language.test.ts fails when a text has no Arabic here.
 */
export const AR: Record<string, string> = {
  // --- Title and menus ---
  'Main menu': 'القائمة الرئيسية',
  Amman: 'عمّان', Legend: 'أسطورة',
  'Skate Amman. Link tricks to score, carry coffee for money, take the spots.': 'سكيت بعمّان. اربط الحركات وجمّع نقاط، وصّل قهوة واطلع بمصاري، وخلّي المواقع إلك.',
  Loading: 'عم بحمّل', Skate: 'يلا سكيت',
  'Two-minute run': 'جولة دقيقتين', 'Coffee shift': 'شفت قهوة', 'Daily run': 'جولة اليوم',
  Boards: 'أحسن النتائج', Goals: 'الأهداف', 'Rider and board': 'السكيتر واللوح', Shop: 'المحل', 'Tricks and controls': 'الحركات والكبسات', Settings: 'الإعدادات',
  'Start in': 'ابدأ من', 'Go to': 'روح على', 'Not played today': 'لسا ما لعبتها اليوم', 'Best {}': 'أحسن إشي {}',
  '{} day running': '{يومين ورا بعض|أيام ورا بعض|يوم}', '{} days running': '{يومين ورا بعض|أيام ورا بعض|يوم ورا بعض}',
  Paused: 'وقفنا شوي', Pause: 'وقّف', 'Keep skating': 'كمّل سكيت', 'End the run': 'خلّص الجولة', 'Restart the run': 'عيد الجولة', 'End the shift': 'خلّص الشفت',
  'Learn the basics': 'اتعلّم الأساسيات', 'Skip the lesson': 'بلاش الدرس', 'Your clip': 'الفيديو تبعك',
  'Now plays without internet too': 'صارت تشتغل بدون نت', '{} could not be loaded. Try again with internet.': 'ما قدرنا نجيب {}. جرّب كمان مرة لما يكون في إنترنت.',
  Time: 'الوقت', Score: 'النقاط', 'Best combo': 'أحسن كومبو', Tricks: 'الحركات', Bails: 'الوقعات',
  Done: 'تمام', Back: 'ارجع', Open: 'لسا', On: 'شغّال', Off: 'مطفي', 'Turn your phone sideways': 'لفّ تلفونك بالعرض',

  // --- Parts of town ---
  'Skate Park': 'السكيت بارك', 'Street Spot': 'وسط البلد', 'Old Amman': 'عمّان القديمة', 'The Wadi': 'الوادي', 'The Citadel': 'جبل القلعة', 'The East End': 'شرق المدينة', 'Around town': 'بكل عمّان',
  'First ride': 'أول مرة', 'Two minutes': 'دقيقتين',

  // --- Settings ---
  Language: 'اللغة', Sound: 'الصوت', Music: 'الموسيقى', Turning: 'اللفّ', Calm: 'هادي', Normal: 'عادي', Sharp: 'قوي',
  Stick: 'عصاية التحكم', 'Under your thumb': 'تحت إصبعك', Fixed: 'ثابتة', 'Steering help': 'مساعدة باللفّ',
  Light: 'الضو', 'Amman now': 'عمّان هسا', Day: 'نهار', Sunset: 'مغرب', Night: 'ليل',
  Camera: 'الكاميرا', Close: 'قريبة', Far: 'بعيدة', Film: 'زي الأفلام', "Rider's eyes": 'بعيون السكيتر', 'Camera: {}': 'الكاميرا: {}',
  'Camera height': 'علوّ الكاميرا', Low: 'واطي', High: 'عالي', 'Width of view': 'قدّيش بتشوف', 'Camera moves for tricks': 'الكاميرا تتحرك مع الحركات',
  'Camera shake': 'رجّة الكاميرا', Gentle: 'خفيف', Full: 'عالآخر', Picture: 'جودة الصورة', Auto: 'لحالها', Medium: 'وسط',
  Vibration: 'رجّة التلفون', 'Gamepad vibration': 'رجّة يد اللعب', 'Try it': 'جرّبها', 'Try it shakes the phone after a second. If you feel nothing, your iPhone does not let games do it.': '«جرّبها» بترجّ التلفون بعد ثانية. إذا ما حسّيت بإشي، الآيفون تبعك مش سامح للألعاب ترجّه.',
  'Motion blur': 'غباش السرعة', 'Slow motion': 'تصوير بطيء', Hints: 'نصايح', 'Ghost of your best run': 'شبح أحسن جولة إلك', 'Record your best combo': 'صوّر أحسن كومبو',
  'Auto lowers the picture quality only when the game runs slow.': '«لحالها» بتنزّل جودة الصورة بس لما اللعبة تبطّئ.',

  // --- After a fall, and the goals of the day ---
  Again: 'كمان مرة', '[R] to try that again, [P] to see it': '[R] عشان تجرّب كمان مرة، [P] عشان تشوفها',
  'Today, anywhere in town': 'اليوم، وين ما كنت بالبلد', 'Today: {}': 'اليوم: {}', 'Goal of the day: JD {}': 'هدف اليوم: {} دينار',
  'Land 8 flips': 'اعمل 8 فليبات', 'Land 6 grabs': 'اعمل 6 مسكات', 'Do 6 grinds': 'زحلق عالريل 6 مرات', 'Do 5 manuals': 'اعمل 5 مانيوال', 'Land 5 spins': 'اعمل 5 لفّات',
  'Grind 60 metres in all': 'زحلق عالريل 60 متر بالمجموع', 'Make 4 perfect landings': 'انزل مية مية 4 مرات', 'Clear 4 gaps, old or new': 'نطّ 4 نطّات، قديمة ولا جديدة', 'Bank 8,000 points in all': 'ثبّت 8,000 نقطة بالمجموع', 'Deliver 2 trays of coffee': 'وصّل صينيتين قهوة',
  'Bank a combo of 5 tricks': 'ثبّت كومبو من 5 حركات', 'Bank a 3,000 point combo': 'ثبّت كومبو بـ 3,000 نقطة', 'Land 2 backflips': 'اعمل باك فليب مرتين', "Finish today's daily run": 'خلّص جولة اليوم',

  // --- Replay ---
  Replay: 'الإعادة', 'Watch the replay': 'شوف الإعادة', 'Watch the last trick again': 'شوف آخر حركة كمان مرة',
  Play: 'شغّل', Half: 'نص السرعة', Slow: 'بطيء', Follow: 'وراه', Tripod: 'واقفة مكانها', 'On the board': 'عند اللوح', Free: 'على كيفك',
  'Your last trick': 'آخر حركة إلك', 'Your last fall': 'آخر وقعة إلك', 'Your last ride': 'آخر مشوار إلك',

  // --- Clip ---
  'Gone when you close the game, so save what you like.': 'بروح لما تسكّر اللعبة، فاحفظ اللي بعجبك.',
  'Save the video': 'احفظ الفيديو', Share: 'شاركه', 'Clip kept: see Pause': 'الفيديو انحفظ: بتلاقيه لما توقّف اللعبة',
  '{} trick combo, {} points. Gone when you close the game, so save what you like.': 'كومبو {حركتين|حركات|حركة}، {2:} نقطة. بروح لما تسكّر اللعبة، فاحفظ اللي بعجبك.',

  // --- Lesson and hints ---
  'Hold [W] to push off': 'ضلّك كابس [W] عشان تمشي', 'Left thumb: push up to roll': 'إصبعك الشمال: ادفش لفوق عشان تمشي',
  'Steer into the ring with [A] [D]': 'لفّ عالحلقة بـ [A] [D]', 'Slide sideways to steer into the ring': 'حرّك إصبعك عالجنب ولفّ عالحلقة',
  'Hold [Space], let go to jump': 'اكبس [Space] وبعدين اتركها عشان تنطّ',
  'Press [J] for a kickflip, without [W]': 'اكبس [J] لكيك فليب، بدون [W]', 'Tap [J] for a kickflip': 'اكبس [J] لكيك فليب',
  'Get up speed with [W] and fly off the ramp in the light': 'سرّع بـ [W] وطير عن الرامب اللي عليه الضو', 'Push up for speed and fly off the ramp': 'ادفش لفوق لتسرّع وطير عن الرامب',
  'Roll along the rail in the light and hold [F]': 'امشي جنب الريل اللي عليه الضو وضلّك كابس [F]', 'Roll along the rail and hold [F]': 'امشي جنب الريل وضلّك كابس [F]',
  'Do two different tricks in a row: they multiply': 'اعمل حركتين مختلفات ورا بعض: النقاط بتتضاعف', 'Two tricks in a row multiply': 'حركتين ورا بعض بضاعفوا النقاط',
  'Do a trick, then [Enter] to bank the points': 'اعمل حركة وبعدين اكبس [Enter] عشان تثبّت النقاط', 'Do a trick, then tap its points to bank them': 'اعمل حركة وبعدين اكبس عالنقاط عشان تثبّتها',
  'Now [Enter]': 'هسا [Enter]', 'Now tap the points': 'هسا اكبس عالنقاط',
  'You can skate': 'صرت سكيتر', 'Off you go': 'يلا، انطلق',
  'Slide it sideways to steer': 'حرّكها عالجنب عشان تلفّ', 'Slide it down to brake': 'اسحبها لتحت عشان تفرمل', 'Tap the points to bank them': 'اكبس عالنقاط عشان تثبّتها',
  'Hold [F] near a rail': 'ضلّك كابس [F] جنب ريل', 'In the air, slide sideways to spin': 'وإنت بالهوا، حرّك إصبعك عالجنب عشان تلفّ', '[Shift] rolls on two wheels': '[Shift] بتمشّيك على عجلين',
  'Off a ramp, tap [K] in the air': 'لما تطير عن رامب، اكبس [K] بالهوا', 'Pause to try a two-minute run': 'وقّف اللعبة وجرّب جولة دقيقتين',
  '[W] to push, [A] [D] to steer': '[W] عشان تدفش، [A] [D] عشان تلفّ', 'Let go and you keep rolling. [C] holds your speed for you': 'اترك وبتضلّك ماشي. [C] بتثبّتلك السرعة',
  'Let go of [W] and press [J] for a kickflip. With [W] [A] [S] [D] it is another flip': 'اترك [W] واكبس [J] لكيك فليب. ومع [W] [A] [S] [D] بتطلع فليب تانية',
  'Hold [F] beside a rail or ledge to grind, balance with [A] [D]': 'ضلّك كابس [F] جنب ريل أو حفّة عشان تزحلق، ووازن حالك بـ [A] [D]',
  '[Shift] lifts into a manual. Balance with [W] [S]': '[Shift] بترفعك على عجلين. وازن حالك بـ [W] [S]',
  'Link different tricks before the bar runs out: each one multiplies': 'اربط حركات مختلفة قبل ما يخلص الشريط: كل وحدة بتضاعف النقاط',
  'Ride straight up a quarter pipe holding [F] to stop on the edge. Let go to drop back in': 'اطلع الكوارتر دغري وإنت كابس [F] عشان توقف عالحفّة. اترك عشان تنزل',
  'Go up a quarter pipe and press [K] in the air': 'اطلع الكوارتر واكبس [K] بالهوا',
  'Hold [F] to grab the bumper': 'ضلّك كابس [F] عشان تتعمشق بالطمبون', 'Start a coffee shift': 'ابدأ شفت قهوة', '[F] starts a coffee shift': '[F] عشان تبدأ شفت قهوة',
  '[E] back on the board': '[E] بترجّعك عاللوح', 'Walk to your board, or [R] to be back on it now': 'امشي للوحك، أو [R] بترجّعك عليه هسا',

  // --- While riding ---
  Special: 'سبيشل', 'Special: press {}': 'السبيشل: اكبس {}', 'Special: {}': 'السبيشل: {}', 'Special ready: Move': 'السبيشل جاهز', 'Special ready: press {}': 'السبيشل جاهز: اكبس {}',
  '{}: special is on the house': '{}: السبيشل علينا', 'Found {} of {}': 'لقيت {} من {}', 'Finish it!': 'كمّلها!', stale: 'معادة', 'km/h': 'كم/س', 'km/h, cruising': 'كم/س، مثبّت',
  '{} trick combo': 'كومبو {حركتين|حركات|حركة}', 'Best combo in {}': 'أحسن كومبو: {}', 'Best combo in The {}': 'أحسن كومبو: {}', 'Goal done: {}, JD {}': 'خلّصت الهدف: {}، {} دينار', 'Goal done: {}': 'خلّصت الهدف: {}', 'New board: {}': 'لوح جديد: {}', 'New gap: {}': 'نطّة جديدة: {}',
  'Found: {}': 'لقيت: {}', 'Lost tape: {}': 'شريط ضايع: {}', '{} is yours: {}': '{} صار إلك: {}', 'Your best at {}: {}': 'أحسن إشي إلك عند {}: {}', 'Past {}': 'سبقت {}',
  '{} seconds of air': '{} ثانية بالهوا', Fakie: 'فيكي', Regular: 'عادي', Perfect: 'مية مية', Sketchy: 'بالزور', 'Needs more air': 'بدها علوّ أكتر', 'Flip sooner': 'اقلب أبكر',
  Cruising: 'السرعة مثبّتة', 'Cruise off': 'فكّينا تثبيت السرعة', 'Run ended': 'خلصت الجولة', 'No short cuts with coffee on your back': 'ما في طرق مختصرة والقهوة على ضهرك',
  Bail: 'وقعة', 'Trick not finished': 'ما كمّلت الحركة', 'Still holding the grab': 'لساتك ماسك اللوح', 'Landed crooked': 'نزلت أعوج', 'Too big a drop': 'العلوّ كبير عليك', 'Hit too hard': 'خبطة قوية', 'Lost balance': 'ضاع توازنك',
  '{} has it with {}': '{} ماخده بـ {}', 'Yours with {}': 'إلك بـ {}', 'Level with {}': 'متعادل مع {}', '{} on {}': '{} عن {}', 'your best': 'أحسن إشي إلك',
  '{} to beat {}': 'ضايلك {} وبتسبق {}',
  Jump: 'نطّ', Flip: 'فليب', Grab: 'مسك', Grind: 'ريل', Move: 'سبيشل', 'Get on': 'اركب', up: 'فوق', down: 'تحت', Space: 'المسافة',

  // --- Coffee ---
  'Follow the arrow. Deliveries add time': 'الحق السهم. كل توصيلة بتزيدك وقت', 'Last cup saved, {} seconds lost': 'لحقت آخر كاسة بس خسرت {ثانيتين|ثواني|ثانية}',
  'One cup spilled, {} left': 'انكبّت كاسة وضلّ {}', '{} in tips gone': 'راح {} من البخشيش', 'Tip {}': 'بخشيش {}', '+{} s': '+{} ث', '+{} seconds': '+{} ثانية', '{}, still hot': '{}، ولسا سخنة',
  Hot: 'سخنة', Cooling: 'عم تبرد', Cold: 'باردة', '{} tips': '{} بخشيش', '{} delivered': 'وصّلت {}', '{} m': '{} م', 'JD {}': '{} دينار',
  'Shift over': 'خلص الشفت', 'Shift over: {} earned': 'خلص الشفت: طلعت بـ {}', 'Another shift': 'كمان شفت',
  'Nothing above it': 'ما في أعلى منها', '{} to {}': 'ضايل {} وبتوصل {}', '{} to Legend': 'ضايل {} وبتوصل الأسطورة', 'Best shifts: {}': 'أحسن شفتات: {}', 'Nothing delivered. The arrow at the top points the way.': 'ما وصّلت إشي. السهم اللي فوق بدلّك عالطريق.',
  'Your best shift. It was {}.': 'هاد أحسن شفت إلك. كان {}.', 'Your first wages.': 'أول مصاري بتطلّعها.', 'Your best shift is {}.': 'أحسن شفت إلك {}.',
  Delivered: 'وصّلت', 'Still hot': 'وهي سخنة', 'Still Hot': 'لسا سخنة', ', still hot': '، ولسا سخنة', 'Full trays': 'صواني كاملة', 'Cups spilled': 'كاسات انكبّت', Tips: 'البخشيش',
  'The Theatre': 'المدرّج', 'The Souk': 'السوق', 'The Old Gate': 'البوابة القديمة', 'West Street': 'الشارع الغربي', 'The West Corner': 'الزاوية الغربية', 'The Plaza': 'الساحة', 'The Steps': 'الدرج', 'The Houses': 'البيوت',
  'The Skate Park': 'السكيت بارك', 'The Wadi Gate': 'بوابة الوادي', 'East Street': 'الشارع الشرقي', 'The Car Park': 'مصفّ السيارات', 'The Pitch': 'الملعب',

  // --- Results and boards ---
  'Run finished': 'خلصت الجولة', 'Go again': 'كمان مرة', 'Your tag on the board': 'اسمك عاللوحة', 'Another tag': 'اسم تاني', 'On the board as': 'عاللوحة باسم',
  Bronze: 'برونزية', Silver: 'فضية', Gold: 'ذهبية', bronze: 'البرونزية', silver: 'الفضية', gold: 'الذهبية', legend: 'الأسطورة',
  'No scores in {} yet. {}': '{}: لسا ما في نتائج. {}', 'No run yet.': 'لسا ما في جولة.', 'Run {}': 'الجولة {}', 'Combo {}.': 'الكومبو {}.', Combo: 'كومبو',
  '{} by day. {}': '{} بالنهار. {}', '{} at sunset. {}': '{} عالمغرب. {}', '{} at night. {}': '{} بالليل. {}',
  '{}/{}: {}': '{}/{}: {}', 'Bronze {}': 'برونزية {}', 'Silver {}': 'فضية {}', 'Gold {}': 'ذهبية {}', 'Legend {}': 'أسطورة {}',
  'Not on the board.': 'مش عاللوحة.', '{} today.': 'المركز {} اليوم.', '{} this week.': 'المركز {} هالأسبوع.', '{} all time.': 'المركز {} من يوم ما بلّشنا.',
  'Level with {}.': 'متعادل مع {}.', '{} behind your own.': 'ناقصك {} عن أحسن إشي إلك.', '{} is {} ahead.': '{} سابقك بـ {}.',
  'Nothing banked.': 'ما ثبّتت ولا نقطة.', 'Your best today is {}.': 'أحسن إشي إلك اليوم {}.', 'Your best here is {}.': 'أحسن إشي إلك هون {}.',
  'New best today, up from {}.': 'كسرت رقمك اليوم، كان {}.', 'New best here, up from {}.': 'كسرت رقمك هون، كان {}.', 'Your first score today.': 'أول نتيجة إلك اليوم.', 'Your first score here.': 'أول نتيجة إلك هون.', 'Best combo too, up from {}.': 'وكمان أحسن كومبو، كان {}.',
  Today: 'اليوم', 'This week': 'هالأسبوع', 'All time': 'من الأول', 'Part of town': 'المنطقة', 'Kind of score': 'شو النتيجة', 'Since when': 'من إيمتى', Rank: 'المركز', Tag: 'الاسم', Rider: 'السكيتر', Date: 'التاريخ',
  'The best single combo of each time you skated.': 'أحسن كومبو من كل مرة لعبت فيها.', 'Nobody yet.': 'لسا ما في حدا.', 'The board did not answer.': 'اللوحة ما عم ترد.', 'House score': 'نتيجة اللعبة', Earlier: 'قبل',
  'Grinds and manuals pay full, the rest half': 'الزحلقة والمانيوال بنقاطهم كاملة والباقي بالنص', 'Grabs pay double': 'المسكات بدبل', 'Flips pay double': 'الفليبات بدبل', 'Named gaps pay triple': 'النطّات اللي إلها اسم بثلاث أضعاف', 'Ninety seconds': 'تسعين ثانية', 'Only your best combo counts': 'بس أحسن كومبو بنحسب',

  // --- Goals ---
  'These count wherever you are in town, and unlock boards.': 'بتنحسب وين ما كنت بالبلد، وبتفتحلك ألواح.', 'Goals count in their own part of town, and unlock boards.': 'كل هدف بنحسب بمنطقته، وبفتحلك ألواح.',
  Gaps: 'النطّات', 'In a two-minute run': 'بجولة الدقيقتين', 'Collect {}': 'لمّ {}', 'Lost tape. {}': 'شريط ضايع. {}', Found: 'لقيته', Medals: 'الميداليات', 'Spots to hold': 'مواقع خلّيها إلك', 'You, {}': 'إنت، {}',
  '{} of {}': '{} من {}',
  'Jiddo on the Oud': 'جدّو عالعود', 'Behind a wall by the east gate': 'ورا حيط عند البوابة الشرقية', 'Cocktail 94': 'كوكتيل ٩٤', "Fell out of somebody's car": 'وقع من سيارة حدا',
  'Weddings 87': 'أفراح ٨٧', 'Up where only a wall ride gets you': 'فوق، وين ما بوصّلك غير الوول رايد', 'Petra Trip 89': 'رحلة البتراء ٨٩', 'Left on the road by a tourist bus': 'نسيه باص سياحة عالطريق',
  'Land 5 ollies': 'اعمل 5 أولي', 'Land 3 kickflips': 'اعمل 3 كيك فليب', 'Land 10 kickflips': 'اعمل 10 كيك فليب', 'Bank a {} point combo': 'ثبّت كومبو بـ {} نقطة', 'Grind {} metres': 'زحلق عالريل {مترين|متر|متر}',
  'Grind 12 metres: copings go round corners': 'زحلق 12 متر: حفّة الكوارتر بتلفّ مع الزوايا',
  'Backflip off a quarter pipe (K)': 'باك فليب عن الكوارتر (K)', 'Land 2 handplants (K going up to the lip)': 'اوقف على إيدك مرتين (K وإنت طالع للحفّة)', 'Land 3 handplants (K going up to the lip)': 'اوقف على إيدك 3 مرات (K وإنت طالع للحفّة)',
  'Land a signature move with a full meter': 'اعمل حركة سبيشل والعدّاد مليان', 'Do 3 wall rides (F in the air by a wall)': 'اعمل 3 وول رايد (F بالهوا جنب حيط)', 'Clear all 5 gaps in the park': 'نطّ الـ 5 نطّات اللي بالسكيت بارك',
  'Land 5 heelflips (S + J)': 'اعمل 5 هيل فليب (S + J)', 'Land 3 360 flips (W + D + J)': 'اعمل 360 فليب 3 مرات (W + D + J)', 'Land 3 double flips (J again mid flip)': 'اعمل 3 فليبات دبل (J كمان مرة بنص الفليب)', 'Do 3 bluntslides (K in a grind)': 'اعمل 3 بلنت سلايد (K وإنت عالريل)',
  'Clear all 5 gaps downtown': 'نطّ الـ 5 نطّات اللي بوسط البلد', 'Pass 5 moving vehicles, fast and close': 'مرّ بسرعة ولزق بـ 5 سيارات ماشية', 'Get 3 tows (F at the back of a bus)': 'اتعمشق 3 مرات (F ورا باص)', 'Stay on the bumper through a corner': 'ضلّك متعمشق بالطمبون عاللفّة',
  'Land 3 540 spins': 'اعمل 3 لفّات 540', 'Land 3 body varials (K in an ollie)': 'اعمل 3 بودي فاريال (K وإنت بالأولي)', 'Clear all 4 gaps in Old Amman': 'نطّ الـ 4 نطّات اللي بعمّان القديمة', 'Land 3 backflips (K above a quarter pipe)': 'اعمل 3 باك فليب (K فوق الكوارتر)',
  'Do 3 reverts (Shift landing on a pipe)': 'اعمل 3 ريفيرت (Shift وإنت نازل عالكوارتر)', 'Clear all 5 gaps in the Wadi': 'نطّ الـ 5 نطّات اللي بالوادي',
  'Deliver a tray of coffee from a cart': 'وصّل صينية قهوة من عرباية', 'Deliver 5 trays while they are hot': 'وصّل 5 صواني وهي سخنة', 'Deliver 6 trays in one shift': 'وصّل 6 صواني بشفت واحد', 'Get a tow with coffee on your back': 'اتعمشق بسيارة والقهوة على ضهرك', 'Deliver 10 trays without a spill': 'وصّل 10 صواني بدون ما تكبّ', 'Clear all 3 gaps in the East End': 'نطّ الـ 3 نطّات اللي بشرق المدينة',
  'Ollie Master': 'معلّم الأولي', 'Flip It': 'اقلبها', '2K Combo': 'كومبو ألفين', '5K Combo': 'كومبو 5 آلاف', 'Rail Master': 'معلّم الريل', 'Head Over Heels': 'فوقاني تحتاني', 'Hands On': 'على إيديك', 'Something Special': 'إشي سبيشل', 'Off the Wall': 'عن الحيط', 'Park Surveyor': 'مسّاح البارك',
  'Heel Yeah': 'يا كعب', 'Street 5K': '5 آلاف بالشارع', '10K Club': 'شلّة العشرة آلاف', 'Tre Flip Pro': 'ملك الـ 360 فليب', 'Long Grind': 'زحليقة طويلة', 'Double Up': 'دبل', 'To Be Blunt': 'بصراحة', 'Mind the Gap': 'دير بالك من الفراغ', 'Defensive Driving': 'سوق بذوق', 'No Change': 'ما معي فراطة', 'End of the Line': 'آخر الخط',
  'Amman 10K': '10 آلاف بعمّان', 'Kickflip Legend': 'أسطورة الكيك فليب', 'Stone Rail': 'ريل الحجر', 'King of Amman': 'ملك عمّان', 'Big Spin': 'اللفّة الكبيرة', 'Out of Body': 'طالع من حاله', 'Rooftop Cat': 'بسّة السطوح',
  'Deep End': 'بالغميق', 'Flash Flood': 'سيل عالغفلة', 'Round the Rim': 'لفّة عالحفّة', 'Upside Downtown': 'البلد بالمقلوب', 'Lip Service': 'عالحفّة', 'Turn It Round': 'لفّها', 'Bridge Builder': 'معلّم جسور',
  'First Order': 'أول طلب', 'Double Shift': 'شفتين ورا بعض', 'Company Car': 'سيارة الشغل', 'Steady Hands': 'إيد ثابتة', 'Valet Parking': 'فاليه',
  'Trash Talk': 'حكي زبالة', 'Special Delivery': 'توصيلة سبيشل', 'Three Down': 'ثلاث درجات', 'Five Down': 'خمس درجات', 'Eight Down': 'ثمن درجات', 'Box Lunch': 'غدا بعلبة', 'Over the Pyramid': 'من فوق الهرم', 'Camel Hump': 'سنام الجمل', 'Express Delivery': 'توصيل سريع', 'Off the Roof': 'عن السطح',
  'Over the Hubba': 'من فوق الحفّة المايلة', 'Souk Runner': 'ركّيض السوق', 'Alley Cat': 'بسّة الزقاق', 'Terrace Hop': 'نطّة المصطبة', 'Dry River': 'سيل ناشف', 'Over the Top': 'من فوق لفوق', 'Lava Flow': 'لافا', 'Speed Bumps': 'مطبّات', 'No Overnight Parking': 'ممنوع تصفّ بالليل', 'Walk on Water': 'ماشي فوق المي',
  'The Box': 'الصندوق', 'The Roof': 'السطح', 'The Park Wall': 'حيط البارك', 'The Quarters': 'الكوارترات', 'The Bowl': 'الحوض', 'The Long Ledge': 'الحفّة الطويلة', 'The Five': 'الخمس درجات', 'The Dock': 'رصيف التحميل', 'The Dumpsters': 'الحاويات', 'The Eight': 'الثمن درجات', 'The Half-pipe': 'الهاف بايب',
  'The Pad': 'المنصّة', 'The Middle Rail': 'الريل اللي بالنص', 'The Cafe Wall': 'حيط القهوة', 'The Hubba': 'الحفّة المايلة', 'The Rollers': 'التموّجات', 'The Seven': 'السبع درجات', 'The Table': 'الطاولة', 'The Pocket': 'الجيبة', 'The Vert': 'الحيط الواقف', 'The Deep End': 'الحوض الغميق',
  'The Ninth Circle': 'الدوّار التاسع', 'The Kerbs': 'الأطاريف', 'The Touchline': 'خط التماس', 'The Late Shift': 'الشفت المتأخر',

  // --- Shop, riders, boards ---
  Head: 'الراس', Face: 'الوجه', Neck: 'الرقبة', 'On the back': 'الضهر', 'Behind the board': 'ورا اللوح', 'To wear': 'للّبس', Yours: 'إلك', 'In use': 'شغّال', Skateboards: 'الألواح', 'Buy {}, JD {}': 'اشتري {}، {} دينار',
  'Wages, combos and goals all pay. Pick something to try it on.': 'الشفتات والكومبو والأهداف كلها بتجيب مصاري. اختار إشي وجرّبه.', '{} short of {}.': 'ناقصك {} عشان تشتري {}.', '{}: press again to buy.': '{}: اكبس كمان مرة عشان تشتري.',
  Beanie: 'طاقية صوف', Cap: 'كاب', Tarboosh: 'طربوش', Headphones: 'سمّاعات', Crown: 'تاج', Sunglasses: 'نظارات شمس', Shemagh: 'شماغ', 'Gold chain': 'سنسال ذهب', Backpack: 'شنتة ضهر', 'Flag cape': 'علم عالضهر', Oud: 'عود', 'Mint trail': 'أثر نعنع', 'Rose trail': 'أثر زهري', 'Blue trail': 'أثر أزرق',
  Starter: 'لوح البداية', Citadel: 'القلعة', 'Rainbow Street': 'شارع الرينبو', Jasmine: 'ياسمين', 'Desert Sun': 'شمس الصحراء', Qahwa: 'قهوة', Graffiti: 'غرافيتي', Zaytoun: 'زيتون', 'Dead Sea': 'البحر الميت', Petra: 'البتراء', Taxi: 'تكسي', 'Amman Nights': 'ليالي عمّان', Dahab: 'ذهب',
  '3 Skate Park challenges': '3 أهداف بالسكيت بارك', '3 Street Spot challenges': '3 أهداف بوسط البلد', 'Cash a 1500-point combo': 'ثبّت كومبو بـ 1500 نقطة', '5 Old Amman challenges': '5 أهداف بعمّان القديمة', '3 goals around town': '3 أهداف وين ما كان بعمّان', 'Every challenge in one zone': 'كل أهداف منطقة وحدة', 'JD {} in the shop': '{} دينار بالمحل',
  Board: 'اللوح', Stance: 'الوقفة', Outfit: 'الأواعي', 'Regular, left foot first': 'ريغولر، إجرك الشمال قدّام', 'Goofy, right foot first': 'غوفي، إجرك اليمين قدّام', 'next to {}': 'مقارنة بـ {}', '{} of 10': '{} من 10',
  Default: 'العادي', Midnight: 'نص الليل', Neon: 'نيون', Stealth: 'مخفي', Ocean: 'بحر', Speed: 'السرعة', Pop: 'النطّ', Spin: 'اللفّ', Balance: 'التوازن', Flow: 'السلاسة',
  Teta: 'تيتا', Jiddo: 'جدّو', Street: 'ستريت', Punk: 'بانك', Police: 'الشرطي', Firefighter: 'الإطفائي', Doctor: 'الدكتورة', Sheriff: 'الشريف', Killer: 'القاتل', Clown: 'المهرّج', Bear: 'الدب', Alien: 'الفضائي', Bigfoot: 'أبو إجر كبيرة', Original: 'الأصلي',
  'Throws nothing away. Half the special meter survives a fall.': 'ما بتكبّ إشي. نص عدّاد السبيشل بضلّ بعد الوقعة.', 'Has stood through worse. Manuals start dead steady.': 'مرق عليه أصعب من هيك. المانيوال عنده ببلّش ثابت زي الحجر.', 'Knows every ledge in town. Grinds slow down half as much.': 'بعرف كل حفّة بالبلد. بخسر سرعة عالريل نص غيره.',
  'Straight is an opinion. Gets away with crooked landings.': 'الدغري وجهة نظر. النزلات العوجا بتمشي عادي.', 'Drivers know better. Cars push him aside, never down.': 'الشوفيرية بعرفوه. السيارات بتزيحه بس ما بتوقّعه.', 'Used to ladders. Lands much bigger drops.': 'متعوّد عالسلالم. بنزل من علوّ أكبر بكتير.',
  'Used to long shifts. Grinds and manuals tire her half as fast.': 'متعوّدة عالشفتات الطويلة. الزحلقة والمانيوال بتعّبوها نص غيرها.', 'Quick hands. Lands flips a touch before they finish.': 'إيده خفيفة. بنزل بالفليب قبل ما تخلص بشوي.', 'Never hurries, never stops. Rolls twice as far on a push.': 'لا بستعجل ولا بوقف. بالدفشة الوحدة بمشي دبل المسافة.',
  'Falls for a living. Back on his feet much sooner.': 'الوقعات شغلته. بقوم أسرع بكتير.', 'Good claws. Holds on to a wall ride longer.': 'مخالبه قوية. بضلّ عالحيط أطول.', 'Never got used to gravity. Floats longer above a pipe.': 'لسا ما تعوّد عالجاذبية. بضلّ طاير فوق الكوارتر أطول.', 'Walls come off worse. Takes a faster hit to knock down.': 'الحيطان هي اللي بتخسر. ما بوقّعه غير خبطة أسرع.', 'Old school. A revert can come twice as late.': 'عالطريقة القديمة. بقدر يتأخر بالريفيرت الضعف.',
  'Coffee Cup': 'كاسة قهوة', Console: 'جهاز ألعاب', 'Digital Camera': 'كاميرا ديجيتال', Hamburger: 'همبرغر', 'Ice Cream': 'بوظة', Pizza: 'بيتزا', Radio: 'راديو', Sushi: 'سوشي', 'VR Goggles': 'نظارات في آر', 'Walkie Talkie': 'ووكي توكي',

  // --- Tricks ---
  Ollie: 'أولي', Kickflip: 'كيك فليب', Impossible: 'إمبوسيبل', Heelflip: 'هيل فليب', 'Pop Shove-it': 'بوب شوفيت', '360 Shove-it': '360 شوفيت', 'Varial Flip': 'فاريال فليب', '360 Flip': '360 فليب', Hardflip: 'هارد فليب',
  'Double {}': '{} دبل', 'Triple {}': '{} تربل', 'Quad {}': '{} كواد', Indy: 'إندي', Nosegrab: 'نوز غراب', Tailgrab: 'تيل غراب', Melon: 'ميلون', Method: 'ميثود', Stalefish: 'ستيل فيش', Judo: 'جودو', Benihana: 'بينيهانا', Airwalk: 'إير ووك',
  Nosegrind: 'نوز غرايند', Boardslide: 'بورد سلايد', Lipslide: 'ليب سلايد', Crooked: 'كروكد', Smith: 'سميث', Noseslide: 'نوز سلايد', Tailslide: 'تيل سلايد', 'Axle Stall': 'أكسل ستول', 'Rock to Fakie': 'روك تو فيكي', 'Tail Stall': 'تيل ستول', 'Smith Stall': 'سميث ستول', 'Feeble Stall': 'فيبل ستول', 'Nose Stall': 'نوز ستول', Disaster: 'ديزاستر', 'Blunt to Fakie': 'بلنت تو فيكي', 'Pivot to Fakie': 'بيفوت تو فيكي',
  Manual: 'مانيوال', 'Nose Manual': 'نوز مانيوال', 'Wall Ride': 'وول رايد', Revert: 'ريفيرت', Boneless: 'بونلس', 'No Comply': 'نو كومبلاي', Powerslide: 'باور سلايد', Air: 'طيران', 'Drop In': 'دروب إن', Backflip: 'باك فليب', McTwist: 'ماك تويست', Handplant: 'وقفة إيد', 'Body Varial': 'بودي فاريال', Bluntslide: 'بلنت سلايد',
  'Seven Hills': 'سبع جبال', 'Amman 900': 'عمّان 900', 'Citadel Plant': 'وقفة القلعة', 'Qahwa Flip': 'فليب القهوة', 'Downtown Darkslide': 'دارك سلايد البلد',
  'Mirror Check': 'دير بالك المراية', 'Right of Way': 'الأولوية إلي', 'Third Lane': 'المسرب الثالث', Afwan: 'عفواً', 'Fare Dodge': 'ببلاش', 'Next Stop': 'الموقف الجاي', 'Round the Block': 'لفّة حول الحارة', 'Lift to {}': 'توصيلة لـ {}',

  // --- List of tricks and controls ---
  'Link tricks before the bar runs out. Every different trick adds one to the multiplier, and repeats are worth half. A trick you lean on goes stale until you land others.': 'اربط الحركات قبل ما يخلص الشريط. كل حركة مختلفة بتزيد المضاعف واحد، والمعادة بنص القيمة. والحركة اللي بتضلّك تعيدها بتخفّ قيمتها لحد ما تعمل غيرها.',
  Ride: 'عاللوح', Flips: 'الفليبات', 'Grabs, in the air': 'المسكات، بالهوا', Grabs: 'المسكات', 'On flat ground': 'عالأرض', 'Grinds, near a rail or ledge': 'الزحلقة، جنب ريل أو حفّة', Grinds: 'الزحلقة', 'On the edge of a ramp, riding straight up it': 'على حفّة الرامب، وإنت طالعه دغري', 'On the edge of a ramp': 'على حفّة الرامب', 'In the air off a ramp': 'بالهوا عن الرامب', Manuals: 'المانيوال', 'Big moves': 'الحركات الكبيرة', 'Special, with a full meter': 'السبيشل، والعدّاد مليان', Style: 'الستايل', 'Traffic, downtown': 'السير، بوسط البلد', Traffic: 'السير', 'On foot and the rest': 'المشي والباقي',
  'Push. Let go and you keep rolling': 'ادفش. اترك وبتضلّك ماشي', 'Cruise: holds your speed until you brake': 'تثبيت السرعة لحد ما تفرمل', Brake: 'بريك', Steer: 'لفّ', 'Ollie: hold, then let go': 'أولي: اكبس وبعدين اترك', 'Spin in the air, 180 to 900': 'لفّ بالهوا، من 180 لـ 900', 'x1.5 to x5': 'x1.5 لـ x5',
  'Hold it landing to soak up a drop': 'ضلّك كابس وإنت نازل عشان تخفّف الخبطة', 'Back to your last safe spot': 'برجّعك لآخر محل أمان', 'Bank the combo now': 'ثبّت الكومبو هسا', '[J] again': '[J] كمان مرة', 'Double, then triple flip': 'فليب دبل وبعدها تربل', 'Powerslide, at speed': 'باور سلايد، وإنت مسرّع',
  'Wall Ride, in the air beside a wall': 'وول رايد، بالهوا جنب حيط', 'Bluntslide, in a grind': 'بلنت سلايد، وإنت عم تزحلق', 'Pop out': 'نطّ عنه', 'Let go of [F]': 'اترك [F]', 'Drop back in': 'انزل من جديد', 'Jump or flip off the edge': 'نطّ أو اعمل فليب عن الحفّة',
  Nothing: 'ولا إشي', 'You turn round and come down forward': 'بتلفّ وبتنزل لقدّام', 'At the edge: turn that way': 'عند الحفّة: لفّ لهالجهة', 'Stay straight and come down fakie': 'خليك دغري وانزل فيكي', 'Hold it on the curve to pump for speed': 'ضلّك كابس عالكوارتر عشان تزيد سرعتك',
  'Press as you land to link it': 'اكبس وإنت نازل عشان تربطها', 'Revert, landing on a pipe': 'ريفيرت، وإنت نازل عالكوارتر', 'Backflip, off a quarter pipe': 'باك فليب، عن الكوارتر', 'McTwist, off a quarter pipe': 'ماك تويست، عن الكوارتر', 'Handplant, riding up to the lip': 'وقفة إيد، وإنت طالع للحفّة', 'Body varial, in a flat ollie': 'بودي فاريال، بأولي عالأرض',
  'Seven Hills, off a quarter pipe': 'سبع جبال، عن الكوارتر', 'Amman 900, off a quarter pipe': 'عمّان 900، عن الكوارتر', 'Citadel Plant, up to the lip': 'وقفة القلعة، عند الحفّة', 'Downtown Darkslide, in a grind': 'دارك سلايد البلد، وإنت عم تزحلق', 'Qahwa Flip, in a flat ollie': 'فليب القهوة، بأولي عالأرض',
  'Finish early and land square: perfect': 'خلّص بكّير وانزل دغري: مية مية', 'Nearly bail: sketchy': 'كنت رح توقع: بالزور', 'Ride into it fakie': 'ادخلها فيكي', 'Mix tricks to raise the rank, D to S+': 'نوّع الحركات عشان ترفع الرتبة، من D لـ S+', 'up to x1.5': 'لحد x1.5', 'Land six signature moves, never one twice in a row': 'اعمل ست حركات سبيشل، وما تعيد نفس الوحدة ورا بعض', 'free special': 'سبيشل ببلاش',
  'Fare Dodge: hold at the back of a bus, truck or Coaster': 'ببلاش: ضلّك كابس ورا باص أو شحن أو كوستر', 'Balance on the bumper': 'وازن حالك عالطمبون', 'Hold to swing out, let go to be slung past': 'ضلّك كابس عشان تتمرجح لبرّا، واترك عشان تنقذف لقدّام', 'Next Stop: still there when it pulls away again': 'الموقف الجاي: ضلّك متعمشق لما يرجع يمشي', 'Round the Block: hold on through a corner': 'لفّة حول الحارة: امسك منيح عاللفّة',
  'Mirror Check: fast and close past a moving vehicle': 'دير بالك المراية: مرّ بسرعة ولزق بسيارة ماشية', 'Right of Way: across its nose': 'الأولوية إلي: اقطع من قدّامها', 'Third Lane: between two of them': 'المسرب الثالث: بين سيارتين', 'Afwan: fast and close past a person': 'عفواً: مرّ بسرعة ولزق بحدا ماشي', '40 to 250': '40 لـ 250', '105 to 450': '105 لـ 450', '145 to 560': '145 لـ 560',
  Walk: 'امشي', Run: 'اركض', 'Back on the board, or just walk up to it': 'ارجع عاللوح، أو بس امشي لعنده', "Camera: close, far, film, rider's eyes": 'الكاميرا: قريبة، بعيدة، زي الأفلام، بعيون السكيتر', 'Right mouse': 'كبسة الماوس اليمين', 'Look around': 'اتطلّع حواليك', 'Next part of town': 'المنطقة اللي بعدها', 'This list': 'هالقائمة',
  'Push. You keep rolling after': 'ادفش. وبعدها بتضلّك ماشي', 'Hold, then let go: ollie': 'اكبس وبعدين اترك: أولي', 'Slide the thumb across: jump into a flip': 'مرّر إصبعك: نطّة بعدها فليب', 'Pushed in the air: spin, 180 to 900': 'إذا دفشتها بالهوا: لفّة من 180 لـ 900', 'As a direction for a trick: flick it': 'عشان تختار جهة الحركة: انقفها', 'The score': 'النقاط', 'Tap it to bank the combo now': 'اكبس عليها عشان تثبّت الكومبو هسا', 'The street': 'الشارع', 'Drag it to look around': 'اسحبه عشان تتطلّع حواليك', 'The stick': 'عصاية التحكم', 'Walk. All the way is running': 'امشي. وادفشها للآخر عشان تركض', 'Back on the board, from anywhere': 'ارجع عاللوح من وين ما كنت', 'Other parts of town, camera, this list': 'باقي المناطق، الكاميرا، هالقائمة',
};
