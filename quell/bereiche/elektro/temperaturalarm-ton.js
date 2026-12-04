"use strict";
/*! ERZEUGT — NICHT VON HAND ÄNDERN. Quelle: src/bereiche/elektro/temperaturalarm-ton.ts (npm run bauen:ts). */
const TemperaturalarmTon = (() => {
    const aufnahmen = {
        taster: 'SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYxLjcuMTAzAAAAAAAAAAAAAAD/83DAAAAAAAAAAAAASW5mbwAAAA8AAAAEAAAC' +
            'WAB6enp6enp6enp6enp6enp6enp6enp6enqmpqampqampqampqampqampqampqampqam09PT09PT09PT09PT09PT09PT09PT' +
            '09PT0/////////////////////////////////8AAAAATGF2YzYxLjE5AAAAAAAAAAAAAAAAJAJxAAAAAAAAAljuh61sAAAA' +
            'AAAAAAAAAAAAAP/zQMQAEch2IAFDMAB9EKucAxZoidNERKHAxcAZMCAgXBwEHA+fB/+sMLUGBIcB9TgwXeGChwv+XeGFvD//' +
            'wwUcHyhw4Xf+fKOJl5D4YKLD4gOBhap//dzID+C23dKAXf6CnaRfCYgD//NCxBMY43bgy4Y4AcRBs9woFyiSr8NMODyoPfqi' +
            'TKf7WdTRMWDGcseHtvwjB2I5RaoNnFOn//x04eHXPOYdGwwNR7/m//3+pph6q5xUcHmYiSI/m+h3///41JEwOuqxT27HBy7C' +
            'wBsj//NAxAsWMYKtlY9AANLI/rywl1ZT39QfzASFGasIgTA2FRorK8jBfYZtZBKCgcm1X+zw+jfP/7m7kx68cfH/Bcf88mzd' +
            'VZXVYZI5Z//lbFG4WgFYBF1q5X5aWiwBgNBp8cWRIUMaWkr/80LEDRNRfhgByUAAhUEWiEUkuSlL/s1ySK2oqKrUM1f/s3//' +
            'Df81wy/wzM21qKmwHQCxpQsLMV/4l///4lO717xKGxLiX/BVbhEVBapMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqo=',
        relais: 'SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYxLjcuMTAzAAAAAAAAAAAAAAD/83DAAAAAAAAAAAAASW5mbwAAAA8AAAAKAAAE' +
            'ywA7Ozs7Ozs7OztRUVFRUVFRUVFRZ2dnZ2dnZ2dnZ319fX19fX19fX2SkpKSkpKSkpKSqKioqKioqKioqL6+vr6+vr6+vr7U' +
            '1NTU1NTU1NTU6urq6urq6urq6v////////////8AAAAATGF2YzYxLjE5AAAAAAAAIj0AAAAAJAP4AAAAAAAABMsfmyGMAAAA' +
            'AAAAAAAAAAAAAP/zQMQAEgpGYClDEAASHd30RNERNw4ty/3d858hCZCfzn/nfI3IQn/1Pnf/87yAYs5znPnoRpznIQhG87oE' +
            'AAAQ0hG9CCwfHAgcBB3/D/rh/5OUB8+qf+///+//AAgWsqxDEzzBdjiJ//NCxBIYgk6tlYYQALRJzZIMgcdwhjEsx1CO5XQz' +
            'wV5NEtr+jaFf5QQGVewT/I/jMZt6mS63ZyHboh8ggDBvqe8gp3cMUBCgVJ9IkYNWUMH7riqKqBUK/+gT/9gFPq///PDP8owB' +
            '/ccH//NAxAwW29q9lYsoAIpJp+gEOlc7QkiibGIHzo6GN29fo//2IgE//WLChyFFw/7rvq/Uuy1sToyWKl91o6Vbh96BwxZl' +
            'F3Szf+j///sd3Z6vY5Rf///////qOD6VttkkcjtkrtkDANr/80LECxdD0xZdiSgCCDimUxM6AZpPBAl34gwzYqwoXFsTKGpE' +
            'GsJF1Qj1Rk2sQjrZLsn+ggxQ+df//8hCTi6tf6e9WZFS/FyCAckWdCIT/////ox2+r3///////yXFNY3445UiBTWjdX/80DE' +
            'ChXQ5wZbz0gCpLlXBgaPRLnNhQkyVbUzSLTq2ZoT7rPFgKlHPSKUooU2KJH7rOLH0LRVg8R1A0+GolxKd9l3U87VBV1YiK+G' +
            'hKd6v877v+RUBQVHgqdVqYNj2vkQvhP73BUit//zQsQNF0I+1lwwR2ycSNANLqLQo5LtpqWSFJMSmHMO2EkcSinbZyjf43TI' +
            'JCZwTnFNLE34DimEtasSU4ua0uK95WLJf1SLkKCh5EQxtaD1Ic67h4pYeYSxZr49iYIHrbLmyFDf289k8f/zQMQMFRDawlph' +
            'hnCd9txALKR0jlIoHI27TiVkzBztBccGikrkqqrDii4ftCCATjmCrFvcKijx6J40DYaCDQ0QKpPKNhS2WW5AsGo0WZd/6/+u' +
            'uYpVZRMSENc2A0BJq2rUk74okk5i//NCxBIUSLKyfUYYAOWLKdSQC1+7ON8WlmgcSgFwyfKoqChtJ08aMzzQ2HKvU+Egb0CZ' +
            'AVCQdNBQNLOlq0LDTOVDXWo8sy5krcO/9SoANiAQQYQDAZiAIAAX8THrwwf5py/0f/T/yE51//NAxBwTie6KP4VQAP/ECBVE' +
            'SKo8Hy//5QLowRQrCqFCBCIX+n/lwuSI8ShVLLNITm//lQKCwFEQVEU9//6k1UxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVV' +
            'VVVVVVVVVVVVVVVVVVX/80LEKAAAA0gBwAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
            'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=',
        hupe: 'SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYxLjcuMTAzAAAAAAAAAAAAAAD/84jAAAAAAAAAAAAASW5mbwAAAA8AAAAMAAAO' +
            'oAAnJycnJycnJzs7Ozs7Ozs7Tk5OTk5OTk5iYmJiYmJiYmJ2dnZ2dnZ2domJiYmJiYmJnZ2dnZ2dnZ2dsbGxsbGxsbHExMTE' +
            'xMTExNjY2NjY2NjY2Ozs7Ozs7Ozs//////////8AAAAATGF2YzYxLjE5AAAAAAAAAAAAAAAAJAOAAAAAAAAADqAwAsSQAAAA' +
            'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
            'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/84jEADfb2oxDWHgBAiD+P4/j+P4/kORikl8b' +
            'ht/3/h+X508YnIDR7AIzSs2rM4U+0ydc7x48eRKXve94anJWGrAFAAQAQAYBMEIa0POs6EMUCsVisVicUCHoeh6HnOaZpnWz' +
            '0xSkB48eMivV6vV6vT6HnOaZOB6BNBcC4ODGc51mgaCGKxkePIlL3ve994o/fs7+Pf//////5vvFHkB4/f33//73ve+/701d' +
            '+r1er3+83///9P/inzd48eU173vSlKUpSBEfv36vT6Hoez4V6vZ497////5vDfvFYrFYrImrx3jygAAAAeHh4epOg8CgAygB' +
            'GQsAWNEgBW1CTT0zeNWS9aVvF8kukhgKT/pWsBQLMMlTeQ6nBjKJidGCCEX/84jEM0p8Fp5fmNgAzOHUNXFqJuPbuNLahz4x' +
            'RFqTBRQFTqAWDJGYCbi0LR4PmCXEMLaZVYvEis3FE0wISw13dAQiVJT0t2CAgTDA9TJYzPVBWWvETC/e7/GGw42zz7nxCcYK' +
            'gxqU0tWtWiUIMIIRYr/e//ijRgB4NCX//6zcsODoemaF9YaVuMdBwuDO9GqkObq3v5DZgA6JBtLeyY73n8+gCw0knfw/4lKQ' +
            '4gQ2lMZltbJ6yy7XX9mv+YAIJFOf//MJwX//vaowI0+H//ylLq9/01NVdkkAG+/LeNK+xCB1dZZfjc//8cCXN///7ohAs///' +
            '+b//0ShDnf//9wsrz///vSBAAyy1Gmxz3Jymv2J3dmrfsQ3SxxwldQSOCk3/84jEHD9EFni53KgA8WQ8aZjGYoBQiC10Gx0L' +
            'ESbIiiZz5sXkiLoDGhnoWihgkBALAwsPwNuREDS4IJgXYtqReOLmRNGZOk2SxDSUGoRYnTYUqRgJGEO8HrFtTNSTSTuti8mx' +
            'igIDAGgwDEYkA4idQv6LYLKICXD59K59A/psmgXVwtyAcNDrI21rQTRbUyaKikITAVFABQlEpD0Tx+iy7JrqpJJzYxFdAwYB' +
            'ADjEJSJJFS2Xa/qzNMuDpAQKQ2snUWa7/+tFZYD4gMCmEAwBh6wfYvLR/1VJOcJoWcGBwMrgYWIc4tsrWyf9VR83MBCS12Fr' +
            'of6JPzI4pk3SN0ld/GhuzGnCY2SgAEADIqDwYCiwRg4hSDAE5CAAj4XaSJf/84jEMkT8FmQQ9ytcde6rTyGEXZ29GrERfEaA' +
            'CQGhQAkCgzGDYdAYhJQgBK2pt4nnkcgs4Lkib0ymHpZQzVO6chZ8tAdayr/r1bVu7Xzxvc1X+htSmUvszEsAgQJE0JdgQDV8' +
            'RuXzsacyar7zltruHKWxbi+cuEQQBS5gSN4dvZVefhd5f7W/ncv1TkpkHh7ElauXrO95fvf45913GlpoinsYCXwCL0M1s79T' +
            'v97nl/2sMO35lsMaXkYiMAsFoFl2Pe/f/pIqLIkAGQmcPo1AkBT7Jf7rQRSLxVIMDaIG0hsCgBHpl9SB9aP1KWXx3CADAffa' +
            'VPfFIYay16ctSOR5SSGo06G4wsOg4YCgOYUCMag+EdcDgYfgiYFAMj4j+BD/84jEMUPsFmQQ7ys+EHSpL1ypnS4RmAqrYCAQ' +
            'I2oSiyRiQOn+8GcECIYNkuVxtpX7jjqOvo9cZxlcWZrS1mgvRPmA2uhB2l7Zs6pu9nN3a9i1SdqRNrCCcwoaD7EfMWARFNYj' +
            '6Rd/IXX3jUpe8+3rc891LSio0MChOYr9x7+svx7r7OXMd47mrxIaBYIx5TnPPLLHDmsc/r3rN2l7SQWoYYHXgKOgyZccvnmZ' +
            '1I00KC8jhLimOADGooAsLCJmjrbVt/OGaQm0DNq9FwmQNijV0f9fWXSkMaBUNAZdQ4gsQ0wWgyS0kqWvdllU9TAn7kDo8uit' +
            'B1mCXJfRyZ8YCfSGYUwV8mHF0TAkADDoMTam6T4oTQ4khoFAoAiOojCSDJz/84jENEXUFmAQ7uvMhiUTU7qOyubhxVckBlAA' +
            '5aOhg2KZuhk5neIJgkACC7LGdxyHLeeT8yl7Y5Ln4lcSdaml0Rihg0eyI9qZ3RX8dcxq91hT8zqRqHWhJcmFIIHXIqjRHFYB' +
            'NPjc1EbVacyv5U385aq23alLuhUCDQti0ttcv5bx3rP63O67WxubjJK7LVwUL/n753943MO1t3dfKY2zQyU0Fyhb8Uu8ufrD' +
            'veZfruHaS1k/qOpLNqKxynqZazZHfpsm8+eEBgNULYOOI8AoAn2S++pN6aRmMYBEQgZrTwXPkAJ80MKzNF1r0upZUGZVRGG7' +
            'oiryjbytzt2bMNROmqxObhUOspXMjKIwEhADyYKauJhmBSiECARgEsTUQEj/84jEL0XsDmQI9ytdAaic2D701d+W7lNp3U9x' +
            'IAJB0AAEmAKDIYYhxRl0kAgDp7OjNV7Uti0ti7eSuIR2MzUcm6eKX2emMWWlRdprH8n45nXrZ0liny7OxVnS5RCBDAyJOkVg' +
            'wkD1NpLbhD3N5Ka1ivl3D/wzsPZPTAhFJkcFO/Yxw/uG8qusbW888L+OGdKSGRLuAVXY9vZ5YW8/wxlGud3ylhpcphdCgJot' +
            'OortLavf27nz/1vLfILYTPOUY0EBMNoRT2ObwZP62dVRmTw8AarOYohsDdZR9f6kK1pqSQIODbgGzh6CwEHGRSy1VnXW9DRT' +
            'OYoYUACwALtYHDbWrliVw9C6K7lQUfLPZfBCmYAAYwdEU0M4E5JGUwsBABD/84jEKkH8Fmi47yr8Fl/0hAqC3Thi3+Na3bpK' +
            '0ytosBhQ1YYukYcA58dkgbojQmTxalIa8z2h9u8/HoU78TgGQzKgrDKWCjHioTHoJTn38dYdywwvX7eHa0y3BBswIbDjknMF' +
            'AZU7kRiNxSD/q9/feZ85aooTk6Q4IwMYAwgpsitkl07qr2qQSJkIlIFhOSomqCdPrZBIzW6J9A6ZCJghXIN5R9GJ40spd03W' +
            'umqTA+C8KYBhEvASAhNoJ1oIf0b1JGI5wGnBoJmRcMCmS1f91oImpeIiFhQGtRKFrRIl9BBZkkmpk2+tArEvbcwYPL7j6RO5' +
            'XmsJ+8ygEABTUweIWX330a+ytL8AgkMBRkQnHCSeYrBbPmbswX42krn4Yhz/84jENUCsFo3g5ifInP5XlcrhteceR4Lpv0Zi' +
            'WZhkCwE7jkRS65EUibX4vEHIhyWX4gzh1G5oS1rqqEILBwLc5hjXJZYpKSu/kswlEYnJXD9Zy5G3BIhuhocDJJx5di64vK4b' +
            'h/KGH8nO7z1Y3bjiwhbMvGX5p60ssYcww5+ubp+yunp6eN32QAyylCm7r3KTDDDDleNxu/UlFjDlJykj45cmWTiBopAuIIIL' +
            'N02TT6jjIgVGKr//rTTTOEwISANqEGHC8bv1031pp9kg/4GJhqpBDoIf9MzJstq1ngliVS5+rne1MrsZlrix8FF1AMUzlrLF' +
            'CQVg1DOFA4AYEvdMOA/UXl9W5TXK1PjNU8slUDQWvoiEpst11Hdxw7QRa5T/84jERTlTxp3jWMAAtnOal3KWplTUsBp32U/I' +
            'VLaKmtSqXdwv03O00qv16Gw2F1xHMwJLwwTDucd7f+lpce17NWU2as7ALQFyvtAr8zWdympscd7vY/V5llcy7qOqVMxqcvcy' +
            'w5urf7ZmZbz7lPf1EobUMSjbLR2LP5Z//93+v1387tfT63e5813n////////MKSlRVXDT9z//3+OXf//3/dYSiELtilQ5X4x' +
            'pOoAEIEYAAQB3kzDHkAQbmZ1y1EzEFjIDXCiSlSAAxq4xsF5kbTCgkMftAXuJi0LGYGCbMWMMzuyYDtebd7QMCjBgLWxDT60' +
            'lPk7YGB5lmJgJulp0GRkgGVlSaUIoFGFK6UqnvMThUVBQCAhh4GAUGmDhGT/84jEclaD3n1zmuABoCMLgACBEcAYcHTC4+rZ' +
            '8x5WBRlhE42jS1ziQCUtSuTlQQlAALNGARlWzwx1vRmQ1CSbRHrQictMiBQJMxm4yaCDBIOVvXou14k/waBOymU3stdx2rXU' +
            'llFR0bRjBAmLTxqVVkRo7lVgyGUyjAYAaU06UxHn/+v/f//35U4BhAeQVhXt0/sFAoSc2Xw/GHTTSViT1izXYKuTzCgsBQwC' +
            'rygz9/+9///r//UxLHUb8xaMQMFMa+FefUCMLjFnb92KKcp2qsmWiz0uKVAIWdcSLzz+tGY0YFBQYCmlPc/r6yB2v/+Vqy3l' +
            'G0WXLvZWra0KoNRFcJQNidGVQmACAcfgiACFLgdDdEJHCyD6EOJc/J6LcGr/84jEKzqLoXgDzHgBhxM43Q1JLXhKhbQ1I4WQ' +
            'fQhxLn5KRbhNhxM5KRNSWvCfDdE1ISyEqE2Jc/J6QYeolzOSkekyYBfi2k5MmIX4nSFQzlOY0jqjp00VDATyGoaraMSHM2WF' +
            'ifRtwXsXEKta/Ft/NrW+a1+KvYuoT6NuCxK5muwq17R8wq1loxK59d6xK5muwq2LqE9Vr3T5XRtwWJXM12FWvaQmFWstGJXP' +
            'rvWJXM13qte0hMKte0fK6NmC+fPtwXsXEJ69rqz60UbVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
            'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=',
        glocke: 'SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYxLjcuMTAzAAAAAAAAAAAAAAD/83DAAAAAAAAAAAAASW5mbwAAAA8AAAAbAAAO' +
            'fAAVFRUeHh4eJycnJzAwMDk5OTlCQkJCS0tLVFRUVF1dXV1mZmZmb29veHh4eIGBgYGKioqTk5OTnJycnKWlpa6urq63t7e3' +
            'wMDAwMnJydLS0tLb29vb5eXl7e3t7ff39/f///8AAAAATGF2YzYxLjE5AAAAAAAAIGoAAAAAJAQ8AAAAAAAADnws1ymiAAAA' +
            'AAAAAAAAAAAAAP/zUMQAGPPWDAFFOAHOeQOEOAAcIpz//mN0MMUwxp55+ee+YY0xqn/8wxlMM8xqDg0IKI4DxLKADg7LjhBh' +
            '8mg3Jn////+hhjTG/mN////+p7oe5hiiOD8SygDwdlxwaGKfV/5n////q6GDQgo0GhkdtsbtorFdqFgRBBZDVo1vhpP/81LE' +
            'ER7ECsJfjGgAwT70N4V6vpXybZ6BcUg3TTMz1bdnQNz+v8eCjBlD1WpP/ra3rV6af6Q9R1/PC4l//T9BDstQnmWVvroqIhLs' +
            'yX/9P6nt8dgcw3eqvUyXSHih6H/9upco6kFILdNUfAdBALjPq79lbrOmq3MVKdLJ4JsCkfyTjP/zUsQMHIvesvXMUAG6o+wO' +
            'lZJTOh84+8f9SpzpxMYqEaGERMPCpzD9VPYfmTDArE/VNT6SOZq8yhIxjbe6XBDBSa39a2vp1///douD87Y8xGq8xlt6M5/b' +
            'zP/+oUQ5k1dXuZY84s32ZmZq/QxJ/9X9R4uqlT30jcZCNgdHSwoDfiYH//NQxA8cg+K6XDIUvY4YQE2Uiu+UgVNuqeKtIHHj' +
            'DHhE+MbSCQNp8O6d+yzpcdK8K6LbxKT7YSS3+9ULHpZU///9KisG6XIGI7Oi89l6qyLqRfpp/3QVxMabrebXOliM5qKZUjMo' +
            '3oued/R23Y8W1lUiSbqm6TmHIQ40swct1j4Fsf/zUsQSHfPmqvRiGxApPigsmPGVKlSYvwxQR/a4KKul0KHS6/OJA3/2QzR8' +
            'NqtU0WrC0VP/2dSIzpt/7JJLbVemz//6taIjyEXWmqkSEk6v385+n///oh3Hi1L6aSXSJI0PrrRUjWiatUp1v//U3XEkG5qF' +
            'JUj3xqQwwMj+LVXNLZnk//NSxBAdE+K6/mGOPLFSbmKz0zwzBfPZ14vEyCF5aTlpZ2coM/OayIuZRRweU40uac1HM3QvNCMP' +
            'b9lSYqLR0rVV//9mQFRvW1Bmipucaca+eYY9Ff//+qCkxfzjTlQ9nMZ/XY9N72eimL//QDi4J8Vqe1R51zbaUugVLtyUZBUg' +
            'ga//81DEER5T5rL8eNSxpFjsM71XrPOBWwzgPBILJsgRUYe5s5hYqxcHVq81WOVLJ3LGlzTHJTnNX0daiyG385aKYTGqxyts' +
            '9dfddeyuPChOzOrmO7V7P//3+9vacrDUjY5dFQ10qiKQs9vmutNOfr+7N1OKF2VqiYR3hGQ1U4RBfjaV//NSxAwaG+K/HHjO' +
            '9cq0iPgl6b8CFpri6mtmNeLnEORwnywfMnZWJHRdTeWMP/mHRqVRyKf2GrOM3C7xxo4SBJW+7JU63r///9EGEznKGslaL/M/' +
            '///6lG/qxztSbu/9r+isn//mA/HktWSXGoTBThMEJs5QjJ4xzZHEX8ddFUx0zFz/81DEGRmb4q5SQNVkajZpr1GV+zLJAnrm' +
            'rp//l9UNs6oKMltJkOLllHwTQir/NzprzTOj///ucGZRV3Fxh3/9P0f/0r9WBbJHs//7qb3znNNb0pb/q/qBKKVqRjEYthWF' +
            'BmnHsYINo+kVRCnVLvZAOBx+RnJ0eIkwXu9zOD//u7n1//NSxCcYU+ay6kDU9f9ER3d7dEM/qroEgib+2eee////U/mOQBQj' +
            'UnzDC6v/X6//f/9aoDL6fMMaeefue9P//339X9AoB2Iq3aX3qXgkIQSO1KKMpmjf9Pm+ol4v1e876EQ1wFs1NeAhQsERyF09' +
            'HhH/5d+OT0jTZZKtq+/OCUJn//T/81LEOxfb5r5UeNTx0////gPhSnVaazf/1+pv//9YwGyT//mqdX33fr+9frNO9I4qlZVX' +
            'mopna2GBqAFbaNjtzl8m4vOB1GJCm+9RKUCojEs436uWcPB63L2l6krIeehf5124uOoqIj0PONsZT+GYm/9Fcy3T2///woRM' +
            '+xv///T////zUMRRGcvmxx56VHT4rHM5j9HY9FShO3pz37t0qZ/o/zCzqlVSanlzW1GChgP9vD7baaLOUOmv59kQJoRosQ2o' +
            'eplFZ7q6XZXxw9Es5tUWyNvdFdTlMeb9NQhb+qWQqY5y3bRv//8QjvOUwaoexys6WSyG9zTv///FZdv/9DjUsnv/81LEXhlz' +
            '4sseMw7Esit/r/p+OEbpp6DQjaENQgjZRbOjb2WNxKUET3rl3Tkfex9lLmG+pa6THlH/dGdUMb1VzVNs7/ofQkT///7f//XE' +
            'kKc8xS48Hx7pf/07Kn//9CMkEKGxqN7uk9GIyimH9T5lzFp3MV2X9DWvdBkFivGrtIn6wf/zUMRuGePitnZplDQIh1H1GPBC' +
            'R+TrDMgm4YnMF7zt/Kkh9zctmGPUpTyr2erlkWcyoqHs+uyTS84eHt/W6p/0//9dHBcC2j3UZv//r+n//9YUB9/mmHmoeah5' +
            '5i5qWRUszm2ua57fc0ZEnmgthoTGptpqeTU3hWUrmAVAYV7dwc//81LEexsT6sJWeNQUBD0K7qXy2Q2eWasuum424yTnHobo' +
            'tAFzGD63MLdQ1nlR77J3u5FRXqeilZ1sl+t6QhlPqr/bV2XSb//v0gggQbNzr//6/06f//1JgUxQRnfMUDJdXNnRWp1IrSK3' +
            'rZTpUjrVN/TLPWH0lXp0VnhkTZNg3ouNov/zUsSEHevetxbC2nlRXiKjwX3ja41eRpoNc3mnzFfLtMOB7uuGQH0ctg/uOHLi' +
            '30eaFQ0fzBAJI74omnoiJjnhkTNs+ukbLRGWLS2/7dXZCtv//8KIKaqus///q/apS2oIIN6CnQZAyApwlUz55PWVmp8zQdBA' +
            '6SiC1OidlzLU1pLN//NQxIIkO+K3Hnra9BSqaZw8c/kUo+mHUWwA2GgiNK4FYIGANUGhPR2qkrK6lbIEV9NA1XHkrU8REO4i' +
            'Wnb8nY8zHXtImbnPa8Thn160sydzyiDj1Y3iUYUtNW7yfytaklIikUVerqVMU79tf/1e95iEwLvTWzMYn2//v+c6vb765//z' +
            'UsRmI8PmovR6YL1QFrMXSS86tFI+6kCypkUlJJpGalGCkj71IM58yQOd9AfPrWK4Jmwi+6iFW4dzX1yiSoLgBwgLsOjlGoQY' +
            'Mqgb5DcQgzHefcf7kU9pSVpzpiQTWjvBE/5Hx3iGiYsXCpXSmm6gYu/5/CeABOr5F6////iYNelG//NSxE0ci+LLHkDPbT3/' +
            '01/mGTOZPf/MIgGCggef59Ns8gaehh7prMuZfRf7bfiA4i1VhVV9/7tRLO0K4vCHpLpRH/mnnG2tQy2pp3L8SF8K7RsQ3pXU' +
            'fopynIPzDnU9XFxjUWq19KKYptjjFbv6up4YDz+rmnGn92tZf//9xEBYe7H/81DEUB6z4sb8exQc7k6fZk6TPz/1SlqapMgV' +
            '2NcxPWpxqFXHUP0VNUVFSnRf9GbzxEBZHj2orVZjaf/5YyyhAUFso2U4iZXfdIRWwco1Hts9sD4kRpXe3udiIQM7H0O+3Hbs' +
            '++4ddPT0hNJ5hyubH1I9WS59UmjYLP2moiMWvpbX//NSxEodg+LG/mDVZf//zQHggOeaxUun/9fzP//9g9Z/2NJEOmmlBZn9' +
            'plbGIdoiM9f5zeweCagoiWRHhGdM0GmoBwwNtT5SHT5tTxLuhZZkx14kVxsz3dsByiJA7xL6T8mlHESzQRNXY30OmqptV29W' +
            'mhVJf9a111Zqf//3NCoFKXf/81DEShuT5r8eehR8d0GI7f1f8x/v///mhJPY832MQ5zjjiIlrVc/Ved6f+rfEWFlVUM3mc43' +
            'GySoQia9akJsiKh8IAETFOQiwnbG5UNrYY+qQsiI1VIJD0Zs45e6G5lchnQjj3c5utFZ8TVP//9dL+r/+pEd48H2Zilf+3mX' +
            '61bd//NSxFAaW+Ku/klavWjv6SmMzpOIZomg91f7JK/b///6PzMHkg5qZjea70cckCrAqbjurt/p2mgD8hEzbLt6n4qmvtta' +
            'Z29PrPhh//q/+cyIIwoOpigamaT1VTjA8JG9bdWOnVN9P//7FivqTH3///3raitXVJyqQnBQghFmMu7p1uf/81LEXBorQrr+' +
            'SNS8Hkw9r3qY4jVF/0AEZSWn8aDQh9taGh5fBZgsPZ0KWH/U35WlX/hmZmb/6xII381VzX81/+zMzNf/DWValASAj8Q1/zP6' +
            't///mNMLEKUrFmN///3///NHoThub/OO5ppCKxN+mb5yZxz+d7t0HwNQskrgq6mgo//zUMRpGcPmklJAlcgykbbEDEFupUcx' +
            'yme2X83XpDrlYrIZS26AMBqtYzl8vQ2VpSlzP6PKgtGCX/q3uVnWb//+4CgVPMNFf/3Vvm///oAwgBn/3oZ5io5jU/1L9St/' +
            'VuhwBFBZEDCf/6KipuYpgYIGQ7CTBQQMEHIdyoqKis3/////81LEdxZz5mZeKcugYplRUUjuVFRUVm///1lllI2UMDBA0cYS' +
            'GChgYIOjihIYGCBhAxESqiLkqqhwMSquuSqqmUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
            'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zUMSTFDM05AwAh3VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
            'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
            'VVVVVVVVVVU=',
    };
    const kanaele = { taster: 'Taster', relais: 'Relais', summer: 'Summer', motor: 'Motor', hupe: 'Horn', glocke: 'Glocke' };
    function erstellen() {
        let kontext = null;
        const melderQuellen = new Map();
        let master = null;
        let bereit = null;
        const puffer = new Map();
        const ausgaenge = new Map();
        const pegelWerte = new Map();
        function pegel(kanal, wert) {
            if (wert === undefined)
                return pegelWerte.get(kanal) ?? 100;
            const neu = Math.max(0, Math.min(100, Number.isFinite(wert) ? wert : 100));
            pegelWerte.set(kanal, neu);
            const node = ausgaenge.get(kanal);
            if (node && kontext)
                node.gain.setTargetAtTime(neu / 100, kontext.currentTime, .03);
            return neu;
        }
        async function start() {
            if (!kontext) {
                const aktuell = new AudioContext();
                kontext = aktuell;
                master = aktuell.createGain();
                master.gain.value = 0;
                master.connect(aktuell.destination);
                for (const name of Object.keys(kanaele)) {
                    const kanal = aktuell.createGain();
                    kanal.gain.value = pegel(name) / 100;
                    kanal.connect(master);
                    ausgaenge.set(name, kanal);
                }
                bereit = Promise.all(Object.entries(aufnahmen).map(async ([name, daten]) => {
                    const bytes = Uint8Array.from(atob(daten), x => x.charCodeAt(0));
                    puffer.set(name, await aktuell.decodeAudioData(bytes.buffer));
                })).then(() => undefined);
            }
            await Promise.all([kontext.resume(), bereit]);
            if (master)
                master.gain.value = 0.32;
        }
        function abspielen(typ, schleife, schneller = 1, kanal = typ) {
            const daten = puffer.get(typ);
            const ausgang = ausgaenge.get(kanal);
            if (!kontext || !ausgang || !daten)
                return null;
            const quelle = kontext.createBufferSource();
            const pegel = kontext.createGain();
            quelle.buffer = daten;
            quelle.loop = schleife;
            quelle.playbackRate.value = schneller;
            pegel.gain.value = schleife ? 0.6 : 1;
            quelle.connect(pegel).connect(ausgang);
            quelle.onended = () => { quelle.disconnect(); pegel.disconnect(); };
            quelle.start();
            return quelle;
        }
        function motor() {
            const aktuell = kontext;
            const ausgang = ausgaenge.get('motor');
            if (!aktuell || !ausgang)
                return null;
            const brummen = aktuell.createGain();
            brummen.gain.setValueAtTime(0, aktuell.currentTime);
            brummen.gain.setTargetAtTime(.09, aktuell.currentTime, .18);
            brummen.connect(ausgang);
            const toene = [49, 100, 151].map((hz, i) => {
                const ton = aktuell.createOscillator();
                const oberton = aktuell.createGain();
                oberton.gain.value = 1 / (i + 1) ** 2;
                ton.frequency.setValueAtTime(hz * .78, aktuell.currentTime);
                ton.frequency.setTargetAtTime(hz, aktuell.currentTime, .19);
                ton.connect(oberton).connect(brummen);
                ton.onended = () => { ton.disconnect(); oberton.disconnect(); };
                ton.start();
                return ton;
            });
            return () => {
                for (const ton of toene)
                    ton.stop();
                brummen.disconnect();
            };
        }
        function melder(id, typ, an) {
            const beenden = melderQuellen.get(id);
            if (an && !beenden) {
                if (typ === 'motor') {
                    const stoppMotor = motor();
                    if (stoppMotor)
                        melderQuellen.set(id, stoppMotor);
                    return;
                }
                const neu = abspielen(typ === 'glocke' ? typ : 'hupe', typ !== 'glocke', typ === 'summer' ? 1.17 : 1, typ);
                if (neu)
                    melderQuellen.set(id, () => neu.stop());
            }
            if (!an && beenden) {
                beenden();
                melderQuellen.delete(id);
            }
        }
        function melderStoppen() {
            for (const beenden of melderQuellen.values())
                beenden();
            melderQuellen.clear();
        }
        function impuls(typ, an) {
            abspielen(typ, false, an ? 1 : 0.85);
        }
        function stopp() {
            melderStoppen();
            if (master)
                master.gain.value = 0;
        }
        function schliessen() {
            stopp();
            if (kontext)
                void kontext.close().catch(() => undefined);
            kontext = null;
            master = null;
            ausgaenge.clear();
        }
        return { start, melder, melderStoppen, impuls, stopp, schliessen, pegel };
    }
    return { erstellen, kanaele };
})();
